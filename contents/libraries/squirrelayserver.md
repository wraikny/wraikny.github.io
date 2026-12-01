---
layout: post
title: SquirrelayServer
published: 2021-10-12
status: archived
tags: library,server,csharp
description: SquirrelayServer は、複数人で遊ぶリアルタイム通信のためのリレーサーバーです。
---

設定ファイルを記述するだけで色々な種類のゲームで利用できることを目指しています。

- [wraikny/SquirrelayServer - GitHub](https://github.com/wraikny/SquirrelayServer)

<!--more-->

C#で記述していて、.NET環境で利用できます。  
SerializationのライブラリとしてMessagePack-CSharpを使用しています。  
RUDP通信のライブラリとしてLiteNetLibを使用しています。

xunitとMoqを利用した単体テストを記述していて、GitHub Actionsで自動実行しています。

名前は動物のリス（Squirrel）と掛けています。

紹介記事はこちら：[リアルタイムリレーサーバーSquirrelayServerの紹介 - AmusementCreators](https://www.amusement-creators.info/articles/squirrelayserver/)
