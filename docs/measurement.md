# 計測の手順

発表で使った記録の取り方です。読み込み表示（`transform: rotate()` を `1s linear infinite` で回す）を 0 個・1 個・200 個置き、Main Thread を止めている間に、ブラウザの全プロセスと macOS の `WindowServer` を同時に 10 秒 `sample` しました。各条件 2 回ずつです。

## 必要なもの

- macOS、`uv`、`node`
- `sudo`：`WindowServer` は別ユーザーのプロセスなので、`sample` に管理者の権限が要る

## ページ

| ページ | 内容 |
|---|---|
| `talk-2026-12/pages/spinner-count/index.html` | 計測用。`?n=<数>` で読み込み表示の数を決める（0 なら 1 つ置くが回さない）。`?delay=<ms>&block=<ms>` で、開いてから少し待って Main Thread を止める |
| `talk-2026-12/pages/demo-looks/index.html` | 発表のデモと同じ読み込み表示を並べたページ。`linear` で回すものと、`steps(12)` で回すもの（12 本の線）がある |

## 実行

```bash
talk-2026-12/scripts/sp-run.sh                  # 3 つのブラウザ × 読み込み表示 0・200・1 × 2 回（約 20 分。最初に sudo のパスワードを聞く）
talk-2026-12/scripts/sample5.sh chrome n1-3 1   # 1 回分だけ取る（引数：ブラウザ・記録の名前・読み込み表示の数）
```

- Chrome は `/tmp/brtl-talk-chrome`、Firefox は `/tmp/brtl-talk-firefox` を専用のプロファイルにして開く
- Safari は毎回終了してから開き直す

記録の置き場所と中身は [versions.md](versions.md#ログの構成) にあります。
