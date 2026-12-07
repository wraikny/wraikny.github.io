# 背景shader

全ページ共通の固定canvasにWebGL 2で背景を描画する。初期表示は従来の紺色のCSSグラデーションを再現し、主ボタンの押下位置から青緑色の円が広がり、4秒で消える。カード上の押下やタッチにも反応する。canvasは操作を受け取らず、リンクやスクロールは通常どおり動作する。

## 構成

| ファイル | 役割 |
| --- | --- |
| `js/shader-config.js` | 状態テクスチャの解像度、表示倍率上限、shaderのURL |
| `js/background_shader.js` | 初期化、状態テクスチャ、共通uniform、入力、描画ループ |
| `js/shaders/background-state.frag` | 前フレームを読み、次フレームの状態を更新 |
| `js/shaders/background-display.frag` | 最新の状態を読み、画面へ背景を描画 |

フラグメントshaderはGLSL ES 3.00。頂点shaderはJavaScript内にあり、`gl_VertexID`から画面全体を覆う三角形を生成する。フラグメント座標は `gl_FragCoord` で取得する。

状態用にRGBA各32bit浮動小数点のテクスチャを2枚確保し、読み取り元と書き込み先を交互に交換する。同じテクスチャへの同時読み書きはしない。初期値は全チャンネル0。画面のリサイズでは状態を破棄しない。既定の1024×1024ではテクスチャだけで合計32MiBを使用する。

解像度は `js/shader-config.js` の `stateResolution` で指定する。幅と高さは独立して変更できる。

```js
stateResolution: Object.freeze({ width: 1024, height: 1024 }),
```

変更後はページを再読み込みすると、その解像度で両方のテクスチャと状態更新用viewportを初期化する。画面サイズ・device pixel ratioには連動しない。現在のクリック履歴は先頭16ピクセルを使用するため、幅16以上・高さ1以上の整数を指定する。GPUのテクスチャ・viewport上限を超える値や不正な値は警告を出し、CSS背景へ戻る。

設定ファイルは `background_shader.js` より先に読み込む。表示canvasのdevice pixel ratio上限とshaderのURLも同じ設定ファイルにまとめる。

状態shaderは毎フレーム全領域を更新する。表示shaderからは同フレームで更新した状態を参照する。フィルタはNEAREST、境界はCLAMP_TO_EDGEで、`texelFetch(u_state, ivec2(x, y), 0)` による正確な読み取りができる。

初期実装では `(0, 0)` から `(15, 0)` に最大16個のクリック履歴を保持する。RGBAは順に原点X、原点Y、開始時の経過秒、有効フラグ。新しい履歴を先頭に挿入し、古い履歴を後ろへ送る。ほかの領域は前フレームの値を維持し、今後の状態更新に使用できる。押し続けても円を追加せず、次の押下で追加する。短い押下や同一フレーム間の連続押下もキューで保持する。円は画面の縦横比を補正し、短辺の45%/秒で広がる。

## 共通プロパティ

両shaderに以下のuniformを設定する。使用しないuniformはGLSLコンパイラに削除されてもよい。

| uniform | 型 | 内容 |
| --- | --- | --- |
| `u_resolution` | `vec2` | 表示canvasの描画解像度px。状態パスでも画面の解像度を渡す |
| `u_stateResolution` | `vec2` | 設定した状態テクスチャの幅・高さ。近傍のUVオフセットは `1.0 / u_stateResolution` |
| `u_time` | `float` | 背景の初期化開始からの経過秒。タブ非表示中も経過する |
| `u_date` | `vec4` | ローカル時刻の年、月（1〜12）、日、午前0時からの秒（小数あり） |
| `u_mouse` | `vec2` | ビューポート左下原点、0〜1の位置。初期値は中央 |
| `u_mouseDown` | `bool` | 主ポインタの主ボタンが押されている間true |
| `u_state` | `sampler2D` | 状態パスでは前フレーム、表示パスでは更新済みの状態 |

ブラウザの `clientX/clientY` はビューポート左上原点なので、Yを反転して正規化する。スクロール量は加えない。タッチ・ペンでは主ポインタの位置を使用する。

追加の入力として `u_pointerPressed`（bool）と `u_clickPosition`（vec2）を状態shaderへ渡す。前者はキューから押下を処理するパスでのみtrue、後者はその押下位置。連続押下があるフレームでは状態パスを押下ごとに実行し、最後に表示パスを1回実行する。

## 負荷と代替表示

描画解像度のdevice pixel ratioは `shader-config.js` の `maxDevicePixelRatio`（初期値1.5）で制限する。状態の解像度は画面サイズによらず固定。タブ非表示中は描画を停止し、復帰時に再開する。フォーカス喪失・タブ非表示・ポインタキャンセルで押下状態と未処理の入力を解除する。

`prefers-reduced-motion: reduce` では同じ背景を静止画として描画し、円を追加しない。設定が変わった場合も追従する。印刷時はcanvasを隠す。

WebGL 2と [EXT_color_buffer_float](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float) が必要。利用できない場合、shader読込・コンパイル・リンク・浮動小数点フレームバッファの作成に失敗した場合、またはcontextを失った場合は従来のCSS背景を使用する。shaderの最初の描画が終わってからCSS背景を隠す。

開発用Watchサーバーでは、Suaveの既定のMIME設定に `.frag` がないため、`tools/FornaxWatch/ShaderRoutes.fs` でProfile用と背景用のshaderを `text/plain` として配信する。このサーバーコードを変更した場合はWatchを再起動する。

## 確認

```sh
node tests/JavaScript/All.test.cjs
node tests/JavaScript/BackgroundShader.browser.cjs
glslangValidator js/shaders/background-state.frag
glslangValidator js/shaders/background-display.frag
dotnet fornax build
dotnet fsi build.fsx --target Test
```

`BackgroundShader.browser.cjs` は一時プロファイルのヘッドレスChromeで実際のWebGL描画を検証する。既定のChromeパスが異なる場合は第1引数に実行ファイルを指定する。状態の読み戻し、フレーム間の連続押下、円の半径と消失、動きを減らす設定、context喪失、WebGL無効時を確認する。SwiftShaderを使用するためGPU性能の測定には使わない。

起動済みのWatchサーバー経由でアセットの取得も検証する場合は、環境変数 `BACKGROUND_SHADER_ORIGIN` に `http://localhost:8080` を設定して同じブラウザテストを実行する。

ブラウザでは背景の配色、カード上を含むクリック位置、縦横の異なる画面、スクロール、タブ復帰を目視でも確認する。
