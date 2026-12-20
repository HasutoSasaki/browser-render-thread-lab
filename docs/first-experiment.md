# 最初の検証（3 つの箱のページと Chrome のトレース）

発表の前に、箱を動かすページで同じことを確かめた記録です。あわせて、静止したページが画面に出るまでの流れを Chrome のトレースで確かめています。版は [versions.md](versions.md) にあります。

## ページ

| ページ | 内容 |
|---|---|
| `index.html` | 3 つの箱を置き、A（青）は CSS の `transform: translateX()`、B（赤）は CSS の `left`、C（緑）は JavaScript が毎フレーム `transform` を設定して同じ動きをさせている。ボタン（または `?delay=<ms>`）で `while (performance.now() < end) {}` を回して Main Thread を止める。`requestAnimationFrame` の回数も表示しているので、止まっている間はカウンターが進まない |
| `static.html` | 枠の中に青い箱が 1 つあるだけの静止ページ。レンダリングの流れを見る用 |
| `shapes.html` | 赤い丸・青い四角・黄色の三角を並べただけの静止ページ。`static.html` の代わりに、同じ流れを Chrome 159 で記録し直した |

## 実行

```bash
scripts/serve.sh                 # http://localhost:8787/ で配る（別ターミナルで）
scripts/run.sh chrome            # index.html を開き、止まっている間に全プロセスを sample（3 秒）
scripts/run.sh safari
scripts/run.sh firefox
scripts/record.sh chrome         # 止まっている間の窓を約 4 秒ぶん連写して GIF にする（ffmpeg が要る）
scripts/run-windowserver.sh      # Safari 用。WindowServer を sample する（sudo が要る）
scripts/trace-static.sh          # static.html の読み込みを Chrome のトレースに記録する（pnpm install が要る）
WINDOW_POS=120,60 scripts/trace-static.sh shapes  # 引数でページを選ぶ（shapes.html → logs/shapes/）。WINDOW_POS は Chrome の窓の位置
PAGE=shapes node scripts/trace-summary.mjs        # trace-summary / trace-order / devtools-open は PAGE でページを選ぶ（既定は static）
node scripts/trace-summary.mjs   # トレースから段階ごとのイベントをスレッド別に数える
node scripts/trace-order.mjs     # 1 回目のフレームについて、段階ごとのイベントを記録が始まった順に出す
node scripts/devtools-open.mjs   # 記録したトレースを DevTools（Performance）に読み込み、Pre-paint〜Commit に拡大したスクリーンショットを 2 枚撮る（trace-static.sh の Chrome を開いたまま実行する）
```

- Chrome は `--user-data-dir=/tmp/brtl-chrome`、Firefox は `-profile /tmp/brtl-ff` で、普段のブラウザとは別のプロセス群として起動する
- Safari は別インスタンスにできないので、起動中の Safari で開く。WebKit のプロセスをすべて sample し、Main Thread が 100% のものを探す
- `record.sh` は窓の番号（window id）で撮る。窓が見えていない Space にあるとブラウザが描画を止めるので、撮るときはその窓が表示されているディスプレイを見えている状態にしておく

## 結果

| | Main Thread を止めたプロセス | 止めている間に動いていたスレッド | GPU 側のプロセス |
|---|---|---|---|
| Chrome 157 | Renderer（`--type=renderer`）の main thread が 100% | 同じ Renderer の `Compositor` スレッド | GPU process の `VizCompositorThread` と `CVDisplayLink` |
| Safari 26 | `com.apple.WebKit.WebContent` の main thread が 100% | WebContent 内には無い（`WebCore: Scrolling` も待ち状態） | `com.apple.WebKit.GPU` は待ち状態。Safari 本体の `CVDisplayLink` が少し動く。OS の `WindowServer` の `ws_main_thread` に `CA::Render::AnimationEvaluator` → `CA::Render::KeyframeAnimation::apply` が出る（`scripts/run-windowserver.sh`） |
| Firefox 160 | コンテンツプロセス（`plugin-container -isForBrowser`）の main thread が 100% | コンテンツプロセス内には無い | `Firefox GPU Helper` の `Renderer`（Metal 経由の GL 描画）、`WRRenderBackend#0`（OMTA の値を計算する sampler thread）、`Compositor`。親プロセス `firefox` の `Compositor`（Core Animation のコミット）と `CVDisplayLink` |

どのブラウザでも、止めている間も青（CSS `transform`）は動き続け、赤（CSS `left`）と緑（JavaScript で `transform`）と rAF のカウンターは止まります（`logs/<browser>/blocked.gif`）。

静止ページのトレース（Chrome 158、2026-11-22）では、Renderer の `CrRendererMain` に ParseHTML / UpdateLayoutTree / Layout / PrePaint / Paint / Layerize / Commit が、`Compositor` に ActivateLayerTree と STEP_GENERATE_COMPOSITOR_FRAME が、`ThreadPoolForegroundWorker` に RasterTask が記録されます。GPU Process では、`CrGpuMain` に RasterDecoderImpl::DoRasterCHROMIUM と SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass / SwapBuffers が、`VizCompositorThread` に STEP_SURFACE_AGGREGATION と DirectRenderer::DrawFrame が記録されます（`logs/static/summary.txt`）。

`shapes.html` のトレース（Chrome 159.0.8154.108、2026-12-20、3 回）でも、同じスレッドに同じイベントが記録され、Layerize は 3 回とも `CrRendererMain` で Commit より前に出ました（`logs/shapes/summary.txt`、`order.txt`）。STEP_SURFACE_AGGREGATION の回数は 5・20・32 回と記録ごとに変わりました。

## 注意

- Chrome の Framework はシンボルが削られているので、関数名はすべて `ChromeMain + オフセット` と出る。この検証では、スレッド名（`Compositor`、`VizCompositorThread` など）だけで判断している。関数名に直したのは登壇時の記録だけ（[symbolication.md](symbolication.md)）
- `sample` は 1ms 間隔で 3 秒 = 約 3000 サンプル。`summary.txt` の `busy/total` は「待ちのシステムコール（`mach_msg2_trap`、`__psynch_cvwait` など）で止まっていなかったサンプル数 / 総サンプル数」
- `devtools-open.mjs` は Chrome がリモートデバッグ用に配る DevTools（`http://localhost:9333/devtools/inspector.html`）を puppeteer で開いている。`devtools://` は CDP から開けないため。保存した `logs/static/trace.json` は、DevTools のページの中で DevTools 自身のモジュール（`TimelinePanel.loadFromFile`）を呼んで読み込ませている。公開された API ではないので、Chrome の版が変わると動かなくなることがある
- `trace-static.sh` の既定の窓の位置（785,-1410）は外部ディスプレイの上を想定している。外部ディスプレイがないと窓が画面外になり、Layout から PrePaint まで約 150ms 空いた（Chrome 159）。その場合は `WINDOW_POS` で画面の中を指定する
- 起動後の最初の読み込み直しだけ、Layout から最初の Paint までが 0.1〜0.6 秒空いた（Chrome 158、原因は未確認）。`trace-static.mjs` は記録の前に 1 回読み込み直している
