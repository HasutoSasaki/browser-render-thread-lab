# browser-render-thread-lab

Main Thread を止めている間も回り続ける CSS アニメーションを、Chrome・Firefox・Safari がどこで動かしているのかを、macOS の `sample` コマンドで確かめた検証です。

## 結果

`transform: rotate()` で回す読み込み表示を 1 個置き、Main Thread を止めている間に記録しました（macOS 26.7.1）。

| ブラウザ | 動かしている場所 | 回したときだけ出た関数 |
|---|---|---|
| Chrome 158 | ページと同じ Renderer プロセスの `Compositor` スレッド | `gfx::TransformAnimationCurve::Tick` |
| Firefox 161 | 別の GPU プロセスの `WRRenderBackend#0` スレッド | `CompositorAnimationStorage::SampleAnimations` |
| Safari 27.2 | ブラウザの外、macOS の `WindowServer`（Core Animation） | `CA::Render::AnimationEvaluator` など |

`linear` を `steps(12)` に変えると、Safari 27.2 だけ Main Thread を止めたときに止まります（[録画](talk-2026-12/videos/)）。回数と読み方は [docs/results.md](docs/results.md) にあります。

## 試す

ページを開いて、Main Thread を止めてみる。

```bash
scripts/serve.sh
# http://localhost:8787/talk-2026-12/pages/demo-looks/?delay=2000&block=5000 を開く
# 2 秒後に Main Thread を 5 秒止める
```

1 回分だけ記録する。WindowServer の記録に sudo が要るので、先に認証しておきます。

```bash
sudo -v
talk-2026-12/scripts/sample5.sh chrome n1-3 1   # Chrome・読み込み表示 1 個を talk-2026-12/logs/sp-chrome-n1-3/ に記録
```

## 構成

| 場所 | 内容 |
|---|---|
| `talk-2026-12/pages/` | 計測とデモに使ったページ |
| `talk-2026-12/scripts/` | 計測と、記録を関数名に直すスクリプト |
| `talk-2026-12/logs/` | 発表で使った `sample` の記録 |
| `talk-2026-12/videos/` | 発表で流した録画 |
| `index.html`・`static.html`・`shapes.html`・`scripts/`・`logs/` | 発表の前に行った最初の検証 |

## ドキュメント

- [計測の手順](docs/measurement.md)
- [関数名に直す手順](docs/symbolication.md)
- [結果と読み方](docs/results.md)
- [記録の版とログの構成](docs/versions.md)
- [最初の検証（3 つの箱のページと Chrome のトレース）](docs/first-experiment.md)

## 関連

- 発表資料：[止まったMain Threadの隣で、誰がアニメーションを動かしているのか（Speaker Deck）](https://speakerdeck.com/hasutosasaki/fec-tokyo-2026)
- 発表の概要：[フロントエンドカンファレンス東京2026（fortee）](https://fortee.jp/fec-tokyo-2026/proposal/6f730a63-be19-4a60-8244-185d0b9a800c)
