---
layout: post
title: MessagePack.Altseed2
published: 2021-04-30
status: released
tags: library,altseed2,csharp,messagepack
description: MessagePack.Altseed2 は、ゲームエンジン [Altseed2](https://altseed.github.io/) 向けの [MessagePack-CSharp](https://github.com/MessagePack-CSharp/MessagePack-CSharp) 拡張ライブラリです。
---

Altseed2 の `Vector2F` や `Vector3F` などの型を、MessagePack でシリアライズできるようになります。NuGet で公開しています。

- [wraikny/MessagePack.Altseed2 - GitHub](https://github.com/wraikny/MessagePack.Altseed2)
- [MessagePack.Altseed2 - NuGet Gallery](https://www.nuget.org/packages/MessagePack.Altseed2/)

対応する型は `Vector2F`／`Vector3F`／`Vector4F`、`Vector2I`／`Vector3I`／`Vector4I`、`Matrix33F`／`Matrix44F`、`Matrix33I`／`Matrix44I`、`RectF`／`RectI`、`Color` です。
`Altseed2Resolver` を標準のリゾルバと組み合わせて使います。
