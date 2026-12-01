---
layout: post
title: Do.fs
published: 2022-10-11
status: released
tags: library,fsharp
description: `InlineIfLambda`属性を利用して最適化された、F#のコンピューテーション式のビルダーの実装です。 MITライセンスで単一ファイルで実装しています。
---

### 対象者と現在の状態

F#で`Option`・`ValueOption`・`Result`・`Lazy`をコンピュテーション式で扱いたい方向けのライブラリです。GitHubで単一のソースファイルとして公開しています。

### 公開先・対応環境・導入

[wraikny/Do.fs - GitHub](https://github.com/wraikny/Do.fs)から`Do.fs`を取得し、利用するコードより前にコンパイルされるようプロジェクトへ追加します。スクリプトからは`#load "Do.fs"`で読み込めます。ソース内のMITライセンス表記を保持して利用してください。

`InlineIfLambda`を扱えるF#環境が必要です。公開プロジェクトでは[.NET Standard 2.0 / 2.1をターゲット](https://github.com/wraikny/Do.fs/blob/master/Do.fs.fsproj)にしています。

### 最小例

`Do.fs`と同じディレクトリに次の`Example.fsx`を置き、`dotnet fsi Example.fsx`で実行します。

```fsharp
#load "Do.fs"

let result = Do.option {
    let! value = Some 41
    return value + 1
}

printfn "%A" result // Some 42
```

### 提供するビルダー

以下の型のビルダーを提供しています。

* `Option<'t>` 
* `ValueOption<'t>` 
* `Result<'t, 'e>` 
* `Lazy<'t>` 

[wraikny/Do.fs - GitHub](https://github.com/wraikny/Do.fs)

<!--more-->

### 担当と工夫

コンピュテーション式ビルダーの実装を公開しました。単一ファイルで組み込める構成にし、`InlineIfLambda`を利用した最適化を取り入れています。参考にした記事は末尾に記載しています。

### Examples

```fsharp
Do.voption {
  let! x = Some 40
  let! y = ValueSome 2
  return x + y
}
|> function
| ValueNone -> printfn "result is none."
| ValueSome a -> printfn "result = %d." a
```

### Reference

Gnicoさんのこちらの記事が参考になりました、ありがとうございます。  

[InlineIfLambdaを用いて効率の良いコンピュテーション式ビルダを作成する by Gnico - Zenn](https://zenn.dev/gnico/articles/5f133dac0585f5)
