# browser-render-thread-lab

CSS アニメーションを動かしたまま JavaScript で Main Thread を止め、「そのあいだアニメーションを動かし続けているのは、どのプロセスのどのスレッドか」を macOS 標準の `sample` コマンドで覗く検証。Chrome / Safari / Firefox で同じページを使って比べる。あわせて、静止したページが画面に出るまでの流れを Chrome のトレースで確かめる。

## 記録の版

記録は 2 回に分けて取っていて、ブラウザの版が違う。

| 記録 | 場所 | 日付 | Chrome | Safari | Firefox | macOS |
|---|---|---|---|---|---|---|
| 最初の検証（箱のページ） | `logs/` | 2026-11-01〜11-22 | 156〜158 | 26.6.2 | 159〜160 | 26.7.1 |
| 登壇時の記録（読み込み表示） | `talk-2026-12/logs/` | 2026-11-29（関数名に直したのは 12-02） | 158.0.8127.89 | 27.2 | 161.0 | 26.7.1 |

最初の検証の版の詳細は `logs/ENV.txt`。フロントエンドカンファレンス東京2026（2026-12-05）の発表「止まったMain Threadの隣で、誰がアニメーションを動かしているのか」は、登壇時の記録を使っている。

## ページ

- `index.html`: 3 つの箱を置き、A（青）は CSS の `transform: translateX()`、B（赤）は CSS の `left`、C（緑）は JavaScript が毎フレーム `transform` を設定して同じ動きをさせている。ボタン（または `?delay=<ms>`）で `while (performance.now() < end) {}` を回して Main Thread を止める。`requestAnimationFrame` の回数も表示しているので、止まっている間はカウンターが進まない
- `static.html`: 枠の中に青い箱が 1 つあるだけの静止ページ。レンダリングの流れを見る用

## 実行

```bash
scripts/serve.sh                 # http://localhost:8787/ で配る（別ターミナルで）
scripts/run.sh chrome            # index.html を開き、止まっている間に全プロセスを sample（3 秒）
scripts/run.sh safari
scripts/run.sh firefox
scripts/record.sh chrome         # 止まっている間の窓を約 4 秒ぶん連写して GIF にする（ffmpeg が要る）
scripts/run-windowserver.sh      # Safari 用。WindowServer を sample する（sudo が要る）
scripts/trace-static.sh          # static.html の読み込みを Chrome のトレースに記録する（pnpm install が要る）
node scripts/trace-summary.mjs   # トレースから段階ごとのイベントをスレッド別に数える
node scripts/trace-order.mjs     # 1 回目のフレームについて、段階ごとのイベントを記録が始まった順に出す
node scripts/devtools-open.mjs   # 記録したトレースを DevTools（Performance）に読み込み、Pre-paint〜Commit に拡大したスクリーンショットを 2 枚撮る（trace-static.sh の Chrome を開いたまま実行する）
```

- Chrome は `--user-data-dir=/tmp/brtl-chrome`、Firefox は `-profile /tmp/brtl-ff` で、普段のブラウザとは別のプロセス群として起動する
- Safari は別インスタンスにできないので、起動中の Safari で開く。WebKit のプロセスをすべて sample し、Main Thread が 100% のものを探す
- `record.sh` は窓の番号（window id）で撮る。窓が見えていない Space にあるとブラウザが描画を止めるので、撮るときはその窓が表示されているディスプレイを見えている状態にしておく
- `logs/<browser>/raw/<pid>.txt` が sample の生出力、`threads.txt` が `ps -M` のスレッド別 CPU、`summary.txt` が `scripts/summarize.mjs` の集計（プロセスごとに、待ち状態でなかったスレッドと、その時に実行していた関数）
- `logs/static/trace.json` が static.html のトレース、`summary.txt` が `trace-summary.mjs` の出力、`order.txt` が `trace-order.mjs` の出力、`devtools-main.png` が DevTools の Main のレーン、`devtools-performance.png` がほかのレーンと Event log も入れた画面

## 結果

実行環境は `logs/ENV.txt`。

| | Main Thread を止めたプロセス | 止めている間に動いていたスレッド | GPU 側のプロセス |
|---|---|---|---|
| Chrome 157 | Renderer（`--type=renderer`）の main thread が 100% | 同じ Renderer の `Compositor` スレッド | GPU process の `VizCompositorThread` と `CVDisplayLink` |
| Safari 26 | `com.apple.WebKit.WebContent` の main thread が 100% | WebContent 内には無い（`WebCore: Scrolling` も待ち状態） | `com.apple.WebKit.GPU` は待ち状態。Safari 本体の `CVDisplayLink` が少し動く。OS の `WindowServer` の `ws_main_thread` に `CA::Render::AnimationEvaluator` → `CA::Render::KeyframeAnimation::apply` が出る（`scripts/run-windowserver.sh`） |
| Firefox 160 | コンテンツプロセス（`plugin-container -isForBrowser`）の main thread が 100% | コンテンツプロセス内には無い | `Firefox GPU Helper` の `Renderer`（Metal 経由の GL 描画）、`WRRenderBackend#0`（OMTA の値を計算する sampler thread）、`Compositor`。親プロセス `firefox` の `Compositor`（Core Animation のコミット）と `CVDisplayLink` |

どのブラウザでも、止めている間も青（CSS `transform`）は動き続け、赤（CSS `left`）と緑（JavaScript で `transform`）と rAF のカウンターは止まる（`logs/<browser>/blocked.gif`）。

静止ページのトレース（Chrome 158、2026-11-22）では、Renderer の `CrRendererMain` に ParseHTML / UpdateLayoutTree / Layout / PrePaint / Paint / Layerize / Commit が、`Compositor` に ActivateLayerTree と STEP_GENERATE_COMPOSITOR_FRAME が、`ThreadPoolForegroundWorker` に RasterTask が記録される。GPU Process では、`CrGpuMain` に RasterDecoderImpl::DoRasterCHROMIUM と SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass / SwapBuffers が、`VizCompositorThread` に STEP_SURFACE_AGGREGATION と DirectRenderer::DrawFrame が記録される（`logs/static/summary.txt`）。

### 注意

- Chrome の Framework はシンボルが削られているので、関数名はすべて `ChromeMain + オフセット` と出る。スレッド名（`Compositor`、`VizCompositorThread` など）だけで判断している
- `sample` は 1ms 間隔で 3 秒 = 約 3000 サンプル。`summary.txt` の `busy/total` は「待ちのシステムコール（`mach_msg2_trap`、`__psynch_cvwait` など）で止まっていなかったサンプル数 / 総サンプル数」
- `devtools-open.mjs` は Chrome がリモートデバッグ用に配る DevTools（`http://localhost:9333/devtools/inspector.html`）を puppeteer で開いている。`devtools://` は CDP から開けないため。保存した `logs/static/trace.json` は、DevTools のページの中で DevTools 自身のモジュール（`TimelinePanel.loadFromFile`）を呼んで読み込ませている。公開された API ではないので、Chrome の版が変わると動かなくなることがある
- 起動後の最初の読み込み直しだけ、Layout から最初の Paint までが 0.1〜0.6 秒空いた（Chrome 158、原因は未確認）。`trace-static.mjs` は記録の前に 1 回読み込み直している

## 登壇時の記録（talk-2026-12/）

発表で使った記録と、そのページ・スクリプト。読み込み表示（`transform: rotate()` を `1s linear infinite` で回す）を 0 個・1 個・200 個置き、Main Thread を止めている間に、ブラウザの全プロセスと macOS の `WindowServer` を同時に 10 秒 `sample` した。各条件 2 回ずつ。

### ページ

- `talk-2026-12/pages/spinner-count/index.html`: `?n=<数>` で読み込み表示の数を決める（0 なら 1 つ置くが回さない）。`?delay=<ms>&block=<ms>` で、開いてから少し待って Main Thread を止める
- `talk-2026-12/pages/demo-looks/index.html`: 発表のデモと同じ読み込み表示を並べたページ。`linear` で回すものと、`steps(12)` で回すもの（12 本の線）がある。`steps()` は Safari 27.2 では Core Animation に渡されず、Main Thread を止めると Safari だけ止まる
- `talk-2026-12/videos/`: 発表で流した録画。`*-linear.mp4` が `linear`、`*-steps.mp4` が `steps(12)`

### 実行

```bash
talk-2026-12/scripts/sp-run.sh   # 3 つのブラウザ × 読み込み表示 0・200・1 × 2 回（約 20 分。最初に sudo のパスワードを聞く）
talk-2026-12/scripts/sample5.sh chrome n1-3 1   # 1 回分だけ取る
```

- `uv` と `node` が要る。`WindowServer` は別ユーザーのプロセスなので、`sample` に `sudo` が要る
- Chrome は `/tmp/brtl-talk-chrome`、Firefox は `/tmp/brtl-talk-firefox` を専用のプロファイルにして開く。Safari は毎回終了してから開き直す

### 記録

- `talk-2026-12/logs/sp-<browser>-n<数>-<回>/`
  - `summary.txt`: `scripts/summarize.mjs` の集計（プロセスごとに、待ち状態でなかったスレッドと、その時に実行していた関数）
  - `raw/<pid>.txt.gz`、`raw/WindowServer.txt.gz`: `sample` の生の出力。容量を抑えるため gzip で縮めてある。`gunzip -k` で戻してから使う
  - `shot-1.png`、`shot-4.png`: 記録の前と後に撮った窓。読み込み表示が回り続けていたかの確認用
  - `compositor-symbolicated.txt`（Chrome）、`wrrb-symbolicated.txt`（Firefox）: 関数名に直した結果
- `talk-2026-12/logs/run-sp.log`: `sp-run.sh` の出力

### 関数名に直す

配布版の Chrome と Firefox は関数名を消しているので、`sample` の出力には「どのファイルの、先頭から何バイト目か」しか残らない。各社が公開している関数名のファイルで、あとから関数名に直した。測り直しはしていない。

どちらも、記録の下のほうの `Binary Images` に、読み込んでいたファイルとビルドの識別子（UUID）が出ている。関数名のファイルは、この UUID が一致するものを使う。

**Chrome（dSYM と atos）**

1. Google が配っている dSYM を落とす。Chrome 158.0.8127.89（arm64）なら `googlechrome-158.0.8127.89-arm64-dsym.tar.bz2`（`https://dl.google.com/chrome/mac/stable/dsym/` にある。Chromium の `tools/mac/download_symbols.py` が使う場所）。圧縮で約 2.7GB、展開で約 8.4GB あるので、このリポジトリには入れていない
2. `dwarfdump --uuid` で、dSYM の UUID が記録の `com.google.Chrome.framework` の UUID と一致することを確かめる
3. `symcomp.py` に、記録・dSYM の中の DWARF ファイル・スレッド名を渡す。中で `atos -arch arm64 -o <DWARF> -l <読み込み位置> <番地…>` を呼んで関数名に直し、待ち（`kevent64`）以外で終わる呼び出しの道筋を回数の多い順に出す

```bash
gunzip -k talk-2026-12/logs/sp-chrome-n1-1/raw/*.gz
python3 talk-2026-12/scripts/symcomp.py talk-2026-12/logs/sp-chrome-n1-1/raw/<Renderer の pid>.txt \
  "<展開先>/Google Chrome Framework.dSYM/Contents/Resources/DWARF/Google Chrome Framework" Compositor
python3 talk-2026-12/scripts/tickcount.py <同じ引数>   # TransformAnimationCurve::Tick を通った回数
python3 talk-2026-12/scripts/kw.py <同じ引数>          # 道筋を「アニメーションを進める」「絵を出す」などに分けて数える
```

**Firefox（Mozilla のシンボルサーバ）**

`symbolicate.mjs` が、Mozilla の公開シンボルサーバ（`https://symbolication.services.mozilla.com/symbolicate/v5`）に問い合わせる。ダウンロードは要らない。送るのは、ファイル名 `XUL`、識別子（UUID のハイフンを除いて末尾に `0`）、先頭からのバイト数だけ。記録に残るのは「戻り先」の番地なので、1 引いて送り、呼び出した側の関数を引く。

```bash
gunzip -k talk-2026-12/logs/sp-firefox-n1-1/raw/*.gz
node talk-2026-12/scripts/symbolicate.mjs talk-2026-12/logs/sp-firefox-n1-1/raw/<GPU プロセスの pid>.txt WRRenderBackend
```

Safari（`WindowServer` の Core Animation）は macOS の部品なので、関数名が最初から出る。`count-func.py` で `CA::Render::AnimationEvaluator` などが出た回数を数えている。

### 結果（発表で使った数字）

| | 値を計算していた場所 | 数えた関数 | 0 個 | 1 個 |
|---|---|---|---|---|
| Chrome 158 | Renderer の `Compositor` | `gfx::TransformAnimationCurve::Tick` | 0・0 | 2・1 |
| Firefox 161 | GPU プロセスの `WRRenderBackend#0` | `CompositorAnimationStorage::SampleAnimations` | 0・0 | 2・6 |
| Safari 27.2 | macOS の `WindowServer`（Core Animation） | `CA::Render::AnimationEvaluator` など | 0・0 | 11・9 |

2 つの数字は 1 回目と 2 回目。`sample` は 1ms ごとに記録するので、10 秒で約 1 万回のうちの回数。回数は少ないが、2 回とも回したときだけ出た。版が変わると結果も変わる。Safari 27.3 beta のリリースノートには、`steps()` なども Safari 本体のプロセス側で計算するようになるとあるが、27.3 では測っていない。
