# 背景shader

全ページ共通の固定canvasにWebGL 2で水面と、その上を流れるインクを描画する。初期状態は静止した水面・インクなしで、従来の紺色のCSSグラデーションを再現する。カーソルを動かすだけでも弱く水面へ作用し、主ボタンの押下で波とインクを加え、押したままドラッグすると強い流れを加える。インクはカーソルを動かさず長押ししている間も供給する。カード上の押下やタッチにも反応する。canvasは操作を受け取らず、リンクやスクロールは通常どおり動作する。

## 構成

| ファイル | 役割 |
| --- | --- |
| `js/shader-config.js` | 状態テクスチャの解像度、表示倍率上限、shaderのURL |
| `js/background_shader.js` | 初期化、状態テクスチャ、共通uniform、入力、描画ループ |
| `js/shaders/background-water-velocity.frag` | 水面の流速とカーソルの作用を更新 |
| `js/shaders/background-water-height.frag` | 更新済み流速から水面の高さを更新 |
| `js/shaders/background-ink-advection.frag` | インクの移流・減衰・供給 |
| `js/shaders/background-ink-overflow.frag` | 容量を超えたインクを近傍へ再分配 |
| `js/shaders/background-display.frag` | 最新の状態を読み、画面へ背景を描画 |
| `js/shaders/background-common.glsl` | テクスチャ参照・補間、ブラシ、水面減衰の共通関数 |

フラグメントshaderはGLSL ES 3.00。頂点shaderはJavaScript内にあり、`gl_VertexID`から画面全体を覆う三角形を生成する。フラグメント座標は `gl_FragCoord` で取得する。

各 `.frag` は独立したprogramとしてコンパイルし、必要なuniformとpassの処理を自身のファイルに宣言する。GLSL標準のincludeは使わず、JavaScriptの `composeShaderSource` が各ファイルの `// @background-common` に共通ソースを挿入する。共通関数はuniformへ暗黙に依存せず、sampler・格子サイズ・設定値を引数で受け取る。displayも同じ補間関数を使用する。コンパイル診断のソース番号は `#line` で0を各 `.frag`、1を共通ファイルへ対応させる。

設定ファイルの `commonShaderUrl` と、`waterVelocityShaderUrl`・`waterHeightShaderUrl`・`inkAdvectionShaderUrl`・`inkOverflowShaderUrl`・`displayShaderUrl` で読み込み先を指定する。ソースはまとめて取得し、初期化時に5つのprogramを作成する。

水面とインクそれぞれにRGBA各32bit浮動小数点のテクスチャを2枚ずつ、合計4枚確保する。読み取り元と書き込み先を交互に交換し、同じテクスチャへの同時読み書きはしない。初期値は全チャンネル0。画面のリサイズでは状態を破棄しない。タッチ主体の設定は256×256で合計4MiB、PC向け設定は1024×1024で64MiBを使用する。

| state | R | G | B | A |
| --- | --- | --- | --- | --- |
| 水面 | 右側セル境界の流速X | 上側セル境界の流速Y | 予備（0） | セル中央の水面変位 |
| インク | 赤×濃度 | 緑×濃度 | 青×濃度 | 濃度 |

解像度は `js/shader-config.js` の `stateResolution` で指定する。幅と高さは独立して変更できる。

`(hover: hover) and (pointer: fine)` に該当する環境は、同じ設定ファイル内の `desktop` を上書きとして適用する。PC向けの指定は `desktop.stateResolution`。タッチ主体の環境はルートの設定を使用する。入力特性は設定選択のヒントとしてのみ使い、PC向けでも起動時の性能判定を通った場合だけ実行する。選択は初期化時に行い、入力環境が変わった場合は再読み込みする。

```js
stateResolution: Object.freeze({ width: 256, height: 256 }),
```

変更後はページを再読み込みすると、指定値を `performance.maxStateDimension` と `maxStatePixels` の両方で制限した解像度で、水面・インク両方のテクスチャと状態更新用viewportを初期化する。縦横比を維持し、画面サイズ・device pixel ratioには連動しない。幅・高さともに2以上の整数を指定する。GPUの上限を超える値や不正な値は警告を出し、CSS背景へ戻る。

設定ファイルは `background_shader.js` より先に読み込む。表示canvasのdevice pixel ratio上限とshaderのURLも同じ設定ファイルにまとめる。

フィルタはNEAREST、境界はCLAMP_TO_EDGE。格子点の値は `texelFetch` で読み取る。インクの移流と表示時の補間はshader内の4点補間で処理し、`OES_texture_float_linear` に依存しない。

## 水面・インクの更新

水面は小振幅を想定した線形浅水モデル。高さを `h`、流速を `v`、波の速度を `c` として、`dv/dt = -c² grad(h)`、`dh/dt = -div(v)` を格子上で更新する。水深の基準値は1。高さはセル中央、流速はセル境界に置く。背景の演出を目的とし、砕波、飛沫、乾いた領域、非線形な流速の自己移流は扱わない。モデルの参考: [Cornell: Linearized Shallow Water Simulation](https://www.cs.cornell.edu/courses/cs5220/2024fa/hw/proj3.html)。

1サブステップはJavaScriptが実行順と読み書きの交換を管理し、次の4つのprogramで処理する。shader内の `u_pass` による分岐は使用しない。

1. `background-water-velocity.frag`: 隣接セルの高さの前進差分から流速を更新し、水面stateの読み書きを交換する。ドラッグは流速へ加える。
2. `background-water-height.frag`: 更新済み流速の後退差分から高さを更新し、水面stateの読み書きを交換する（symplectic Euler）。
3. `background-ink-advection.frag`: 更新済み流速でインクの元の位置を中点法で逆追跡し、色・濃度を移流してインクstateを交換する。
4. `background-ink-overflow.frag`: インクの容量超過に応じて上下左右のセルと色・濃度を交換し、インクstateを交換する。

水面と流速は減衰し、画面端の短辺8%の領域では追加で減衰させる。外側へ出る法線流速は0とするため、端は完全無反射ではない。正方形でない画面・stateでも短辺を1とした領域と格子幅で計算する。

描画と状態更新はそれぞれ `performance.displayFps` と `stateFps` で頻度を制限する（タッチ主体は両方最大30Hz、PC向けは表示最大60Hz・状態更新最大30Hz）。シミュレーションの刻みは設定の `timeStep` と、`0.65 / (c * sqrt(1/dx² + 1/dy²))` の小さい方。高解像度ほど安定性のため刻みが小さくなる。1回の状態更新の計算回数は `maxSubSteps`（タッチ主体2、PC向け8）で制限する。追いつけない時間を蓄積せず、計算負荷の増加を避けるため時間進行を遅くする。タブ復帰時にも非表示中の時間をまとめて処理しない。ブラウザの描画周期によって実際の頻度は上限より低くなる場合がある。

押下は正規化位置とその時点の色をキューに記録し、時間を進めない入力パスでガウス形の水面変位とインクを加える。短い押下も保持する。インクの色は青緑・紫・金の順に切り替える。カーソル移動は実時間あたりの移動量から流速を求め、短辺0.6/秒を上限として力を加える。非押下時の強さは `hoverStrength`、押下時は `dragStrength`。静止しているカーソルは流速を加えないが、押下中は毎秒 `inkRate` に応じてインクを加え続ける。

各セルのインク濃度が `inkCapacity` を超えると、超過量の差を圧力として隣接セルへ移す。色は濃度で重み付けして保持し、移動元の混合色を量と一緒に移す。各境界の移動量を双方で逆符号に計算するため、この再分配パスではRGBA各成分の合計を保存する。外周では外へ流出させない。

容量は瞬時の切り捨て上限ではなく、横へ広がり始める基準。移動待ちの超過分は同じセルに保持し、継ぎ足したインクが消えないようにする。容量を超える領域は隣接セルへの移動を繰り返して広がる。1境界の交換係数は最大0.24として負の濃度を防ぎ、縦横の格子幅の違いも補正する。`inkSpread` は格子上の交換速度であり、解像度変更時には見た目に応じて調整する。インクの移流は近似計算であり、`inkFade` による意図した減衰もあるため、シミュレーション全体で厳密な量の保存を保証するものではない。

表示shaderは高さの勾配から法線を作り、背景の屈折風の歪みと照明を加え、インクの濃度から不透明度を計算する。

### 設定値

`shader-config.js` の `simulation` で調整する。速度・半径は画面短辺を1とした単位、時間は秒。

| 設定 | 初期値 | 内容 |
| --- | --- | --- |
| `timeStep` | 1/30 | 1回の更新時間の上限 |
| `maxSubSteps` | タッチ主体2 / PC向け8 | 1回の状態更新で実行する最大計算回数 |
| `waveSpeed` | 0.12 | 波の伝播速度 |
| `damping` / `edgeDamping` | 0.6 / 10 | 水面の減衰率 / 端の追加減衰率 |
| `brushRadius` | 0.035 | 波・インク・ドラッグの作用半径。極端に低い解像度では格子幅に合わせて広げる |
| `waveImpulse` | 0.025 | 押下による水面変位 |
| `dragStrength` | 4 | ドラッグの流速への作用 |
| `hoverStrength` | 0.5 | ボタンを押さずに移動したときの流速への作用 |
| `inkAmount` / `inkRate` | 2.0 / 3.0 | 押下1回のインク量 / 押下中の毎秒供給量 |
| `inkFade` | 0.02 | インクの減衰率 |
| `inkCapacity` | 1 | 隣接セルへ押し広げ始める濃度 |
| `inkSpread` | 24 | 容量超過分の格子上の交換速度（毎秒） |
| `colors` | 青緑・紫・金 | インクのRGB配列（各成分0〜1） |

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
| `u_water` / `u_ink` | `sampler2D` | 各パス時点での最新の読み取り側state |

ブラウザの `clientX/clientY` はビューポート左上原点なので、Yを反転して正規化する。スクロール量は加えない。タッチ・ペンでは主ポインタの位置を使用する。

この入力時の変換以降は、state・displayとも正規化座標をそのまま使用する。背景描画のために左上原点へ戻す変換は行わない。光の中心も左下原点で定義し、グラデーションの角度はX軸の正方向から反時計回りの度数で指定する。

状態shaderには追加で `u_dt`、`u_pointerPressed`、`u_clickPosition`、`u_mouseVelocity`、`u_inkColor` と、シミュレーション設定に対応するuniformを渡す。各ファイルでは、そのpassが参照するuniformだけを宣言する。`u_time` は表示用の経過時間、`u_dt` は安定性を制限した1回の更新時間として区別する。

## 負荷と代替表示

描画解像度は選択された設定のdevice pixel ratio・最大辺・総画素数のすべてで制限する。タッチ主体はDPR 1・最大辺1536・1048576画素、PC向けはDPR 1.5・最大辺2560・2073600画素。DPR 4の端末でも無制限には拡大しない。状態は別に制限し、タッチ主体の上限は最大辺256・65536画素、PC向けは最大辺1024・1048576画素。タブ非表示中は描画を停止し、復帰時に再開する。フォーカス喪失・タブ非表示・ポインタキャンセルで押下状態と未処理の入力を解除する。

`prefers-reduced-motion: reduce` またはデータ節約設定では、初期化せずCSS背景を使う。実行中に動きを減らす設定へ切り替わった場合もリソースを解放してCSSへ戻る。再有効化はページの再読み込みで行う。印刷時はcanvasを隠す。

起動時は `failIfMajorPerformanceCaveat` を指定し、WebGL 2・浮動小数点描画の対応を確認する。起動用の試験描画はcanvasをDOMへ追加せずに行う。2回のウォームアップ後に5回測定し、GPU timer queryの中央値が8ms以内、または拡張がない場合にfenceによる完了待ち時間の中央値が20ms以内であれば実行する。150msのタイムアウト、無効な計測、タブ非表示、context喪失では実行しない。fenceは待ち時間0でポーリングし、通常の描画で `finish` や `readPixels` は使わない。

端末名やGPU名から性能を推測しない。判定に通った場合だけcanvasを追加し、最初の表示後にCSS背景を隠す。実行中も表示フレーム間隔が100ms超の状態が8回続いたら停止し、program・テクスチャ・framebufferを解放する。詳しい調査・比較条件は [背景shaderの性能対策](background-shader-performance.md) を参照。

WebGL 2と [EXT_color_buffer_float](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float) が必要。利用できない場合、shader読込・コンパイル・リンク・浮動小数点フレームバッファの作成に失敗した場合、またはcontextを失った場合は従来のCSS背景を使用する。shaderの最初の描画が終わってからCSS背景を隠す。

開発用Watchサーバーでは、Suaveの既定のMIME設定に `.frag`・`.glsl` がないため、`tools/FornaxWatch/ShaderRoutes.fs` でProfile用・背景用shaderと共通GLSLを `text/plain` として配信する。このサーバーコードを変更した場合はWatchを再起動する。

## 確認

```sh
node tests/JavaScript/All.test.cjs
node tests/JavaScript/BackgroundShader.browser.cjs
node tools/validate-background-shaders.cjs
dotnet fornax build
dotnet fsi build.fsx --target Test
```

`BackgroundShader.browser.cjs` は一時プロファイルのヘッドレスChromeで実際のWebGL描画を検証する。既定のChromeパスが異なる場合は第1引数に実行ファイルを指定する。96×48での4枚のテクスチャ確保、短い連続押下の位置・色、水面の波の伝播、一定流速でのインク移流、ドラッグ、継続更新の数値安定性、動きを減らす設定、context喪失、WebGL無効時を確認する。SwiftShaderを使用するためGPU性能の測定には使わない。

水面の陰影は合成済みの背景・インクの色に対する倍率で適用し、明度倍率の下限を0.65とする。鏡面反射は平面との差分を使い、負の差分も倍率へ反映する。暗い背景へ負のRGBを直接加算しないため、強い傾斜で黒つぶれしにくい。傾斜した水面を与えて黒つぶれを検出する描画テストも含む。

起動済みのWatchサーバー経由でアセットの取得も検証する場合は、環境変数 `BACKGROUND_SHADER_ORIGIN` に `http://localhost:8080` を設定して同じブラウザテストを実行する。

ブラウザでは背景の配色、カード上を含むクリック位置、縦横の異なる画面、スクロール、タブ復帰を目視でも確認する。

`/empty/` は本文が空のsingle page。本文が空の場合は記事カードを生成しない。ヘッダーのページ一覧に「Empty」を常に表示し、ページの表示自体はshaderの性能判定に依存しない。shaderは通常どおり性能判定に合格した場合だけ実行する。専用の `empty-page` クラスと `js/empty-interaction.js` により、このページだけスクロールや描画領域の標準タッチ操作を抑止し、ナビゲーションの操作は許可する。
