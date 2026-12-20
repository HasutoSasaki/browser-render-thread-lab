# 記録の版とログの構成

## 記録の版

記録は 2 回に分けて取っていて（あとから静止ページの記録だけ取り直しています）、ブラウザの版が違います。

| 記録 | 場所 | 日付 | Chrome | Safari | Firefox | macOS |
|---|---|---|---|---|---|---|
| 最初の検証（箱のページ） | `logs/` | 2026-11-01〜11-22 | 156〜158 | 26.6.2 | 159〜160 | 26.7.1 |
| 静止ページの記録し直し（図形のページ） | `logs/shapes/` | 2026-12-20 | 159.0.8154.108 | − | − | 26.7.1 |
| 登壇時の記録（読み込み表示） | `talk-2026-12/logs/` | 2026-11-29（関数名に直したのは 12-02） | 158.0.8127.89 | 27.2 | 161.0 | 26.7.1 |

最初の検証の版の詳細は `logs/ENV.txt` にあります。フロントエンドカンファレンス東京2026（2026-12-05）の発表は、登壇時の記録を使っています。

## ログの構成

### 登壇時の記録

`talk-2026-12/logs/sp-<browser>-n<数>-<回>/`

| ファイル | 内容 |
|---|---|
| `summary.txt` | `scripts/summarize.mjs` の集計（プロセスごとに、待ち状態でなかったスレッドと、その時に実行していた関数） |
| `raw/<pid>.txt.gz`、`raw/WindowServer.txt.gz` | `sample` の生の出力。容量を抑えるため gzip で縮めてある。`gunzip -k` で戻してから使う |
| `shot-1.png`、`shot-4.png` | 記録の前と後に撮った窓。読み込み表示が回り続けていたかの確認用 |
| `compositor-symbolicated.txt`（Chrome）、`wrrb-symbolicated.txt`（Firefox） | 関数名に直した結果 |

`talk-2026-12/logs/run-sp.log` は `sp-run.sh` の出力です。

### 最初の検証

| ファイル | 内容 |
|---|---|
| `logs/<browser>/raw/<pid>.txt` | `sample` の生出力 |
| `logs/<browser>/threads.txt` | `ps -M` のスレッド別 CPU |
| `logs/<browser>/summary.txt` | `scripts/summarize.mjs` の集計 |
| `logs/<browser>/blocked.gif` | 止めている間の窓 |
| `logs/static/trace.json` | `static.html` のトレース |
| `logs/static/summary.txt`、`order.txt` | `trace-summary.mjs`、`trace-order.mjs` の出力 |
| `logs/static/devtools-main.png` | DevTools の Main のレーン |
| `logs/static/devtools-performance.png` | ほかのレーンと Event log も入れた画面 |
| `logs/shapes/` | `shapes.html` の同じ一式（`trace.json`、`summary.txt`、`order.txt`、`devtools-main.png`、`devtools-performance.png`）と、ページの画面 `mock.png` |
