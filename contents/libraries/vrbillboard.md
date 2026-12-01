---
layout: post
title: VR Billboard Shader
published: 2019-3-20
status: archived
tags: library,shader,unity,vrchat
description: VR向けのBillboardライクなシェーダ(Unity)です。 VR状態で頭を振ってもくるくると回転しません。
---

[VR Billboard Shader](https://wraikny.booth.pm/items/1196602)

<!--more-->

通常のパーティクル等に利用されるビルボードシェーダの実装としては、座標変換の際にCameraのView座標系を基準にして頂点位置を指定することでカメラに水平方向にメッシュを貼ります。しかしVR内においては、その実装だと首を回した際にカメラの動きに追従してメッシュが回転する様子が露骨にわかってしまい、ゲーム内での体験を損なってしまいます。そこで本Shaderではオブジェクトから両眼の中点の方向に垂直な面にメッシュを貼ることで常にカメラの方向に向くようにしました。
