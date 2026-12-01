---
layout: post
title: Altseed2 (OSS, 複数人開発)
published: 2021-4-30
status: released
tags: library,altseed2,cpp,csharp,game-engine
systemTags: pinned-1
description: Altseed2 は画面描画・音・入力・衝突判定などの機能をまとめたゲームエンジンです。 筑波大学ゲーム制作サークル Amusement Creators のメンバーと卒業生によるチーム開発を行いました。
---

### 対象者と現在の状態

C# / .NETで2Dゲームを作る方向けのゲームエンジンです。公開済みのOSSで、私はチームの一員としてフォント・文字描画、入力、ポストエフェクト、ツールなどの開発を担当しました。

### 公開先・対応環境・導入

- [Altseed2](http://altseed.github.io)
- [Altseed2 - NuGet Gallery](https://www.nuget.org/packages/Altseed2/)
- [C#版のソースコード・README](https://github.com/altseed/Altseed2-csharp)

公式案内の対象はWindows・macOS・Linuxです。必要なOSバージョンや描画環境は、[公式サイトの必要な環境](https://altseed.github.io/#必要な環境)を確認してください。

C#のコンソールプロジェクトへNuGetパッケージを追加して利用します。

```sh
dotnet add package Altseed2
```

導入の詳細は[公式チュートリアル](https://altseed.github.io/Tutorials/Chap0/index.html)を参照してください。

### 最小例：ウィンドウを開く

以下を`Program.cs`に記述すると、ウィンドウを開いて閉じるまで更新します。

```csharp
using Altseed2;

class Program
{
    static void Main()
    {
        if (!Engine.Initialize("Altseed2 example", 640, 480)) return;
        while (Engine.DoEvents())
        {
            Engine.Update();
        }
        Engine.Terminate();
    }
}
```

利用した作品として、[RouteTiles](/games/routetiles.html)や[TerritoryBattle](/games/territorybattle.html)も掲載しています。

<!--more-->

### 自分の担当

メインコミッターの一人として、主に以下の機能の開発に関わりました。

* フォント・文字描画 (C++, medfgen)
* ジョイスティック (C++, glfw)
* ポストエフェクト (C++, C#, HLSL)
* ロガー (C++)
* .NETツールの作成 (C#)
* 全体的なバグ修正・リファクタリング (C++, C#)
* C++ to Rust FFIコード自動生成 (Python, Rust)
* 一部のCI設定
