# Aftergreen

**「テストは通りました」のあとに、AIがコードを編集していませんか？**

Claude Code や Codex の作業ログから、テストと編集の前後関係を確認できます。画面は日本語と英語に対応しています。

[デモを開く](https://katayama502.github.io/aftergreen/) ・ [オフライン版をダウンロード](https://github.com/katayama502/aftergreen/raw/refs/heads/main/index.html) ・ [English](README.md)

![9行目の合格後、11行目と13行目で再編集した架空の例](timeline.svg)

## 使い方

1. デモの「例を試す」で4つのケースを切り替えます。最初の例では、9行目で始まったテストが通ったあと、11行目と13行目で編集しています。
2. 自分のログには、ダウンロードした index.html を確認してオフラインで開く方法がおすすめです。一般的な CLI の保存先は Claude Code が `~/.claude/projects/`、Codex が `~/.codex/sessions/` です。Mac の Finder では ⌘ + Shift + G で移動先を入力できます。
3. 1セッション分の JSONL（32 MiB まで）をドロップするか貼り付けます。実行履歴は新しい順で、行番号から元の記録を確認できます。
4. 「再確認文をコピー」で再テストの依頼文を作れます。共有用に Markdown または PNG も保存できます。

## 判定結果

| 表示 | 読み方 |
| --- | --- |
| STALE | テスト開始以降に編集の形跡があります。最新版で再実行してください。 |
| COMPOUND | パイプや複合コマンドのため、結果を単独で確認できません。 |
| LIMITED | 対象が限定されたか、スキップされた可能性があります。 |
| FAILED | 失敗の出力、ツールエラー、またはゼロ以外の終了コードが見つかりました。 |
| UNKNOWN | 実行結果の欠落や操作の重複などがあり、判定できません。 |
| NONE | 対応するテスト実行が見つかりません。 |
| CURRENT | 最後に認識したテストの合格記録があり、その後の編集を検出していません。 |

## コマンドラインで試す

Node.js 18 以降なら追加パッケージは不要です。

```sh
git clone https://github.com/katayama502/aftergreen.git
cd aftergreen
node cli.cjs stale.jsonl
node cli.cjs current.jsonl --check
node cli.cjs --md stale.jsonl
node --test test.cjs
```

`--check` 指定時は CURRENT で終了コード 0、その他の判定で 1、読み込みや引数のエラーで 2 を返します。

## 判定の限界

ログに記録された順序と、認識できた最後のテストを基準にしています。別のテスト群の失敗、ログ外での変更、独自スクリプト内部の動き、サブエージェントの作業などは別途確認してください。出力の解析は主に英語に対応し、ツールのバージョンや設定によっては判定できません。CURRENT でもプロジェクト全体の合格は保証されません。通常のテストや CI と併用してください。

解析はブラウザー内または手元の CLI で行い、ログ内のコマンドは実行しません。ページの取得時には GitHub Pages への通信があります。レポートには会話本文、パス、コマンドの引数、生の出力を含めません。共有前には内容を確認し、Issue には架空の最小例だけを添えてください。

[対応形式と開発手順](README.md) ・ [MIT ライセンス](LICENSE)
