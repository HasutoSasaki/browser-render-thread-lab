// 使い方: node scripts/devtools-open.mjs（scripts/trace-static.sh のあと、Chrome を開いたまま実行する）
// 9333 番で待つ Chrome の DevTools（Performance）に logs/static/trace.json を読み込ませ、
// 最初のフレームの Pre-paint から Commit までに拡大し、Main のレーンを logs/static/devtools-main.png に、
// ほかのレーンと Event log も入れた画面を logs/static/devtools-performance.png に保存する
// devtools:// は CDP から開けないため、リモートデバッグ用に Chrome が配っている DevTools（http）を使う
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const PAGE = process.env.PAGE ?? 'static';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const targets = await (await fetch('http://localhost:9333/json')).json();
const target = targets.find((t) => t.type === 'page' && t.url.includes(`${PAGE}.html`));
if (!target) throw new Error(`${PAGE}.html のタブが見つかりません`);

const browser = await puppeteer.connect({ browserURL: 'http://localhost:9333' });
// 前に開いた DevTools のタブが残っていれば閉じる
for (const p of await browser.pages()) if (p.url().includes('/devtools/inspector.html')) await p.close();
const page = await browser.newPage();
await page.setViewport({ width: 1400, height: 660, deviceScaleFactor: 2 });
const url = `http://localhost:9333/devtools/inspector.html?ws=localhost:9333/devtools/page/${target.id}&panel=timeline`;

// 左側のページ表示（screencast）を出さない設定にしてから、開き直す
await page.goto(url);
await wait(3000);
await page.evaluate(async () => {
  const common = await import('./core/common/common.js');
  common.Settings.Settings.instance().createSetting('screencast-enabled', true).set(false);
});
await page.goto(url);
await page.bringToFront(); // 裏のタブのままだと、トレースの読み込みが進まない
await wait(5000);

// DevTools のページの中で、DevTools 自身のモジュールを使って操作する（公開された API ではないので、版が変わると動かなくなることがある）
// shadow DOM をまたいで、表示されている文字（または aria-label）が一致するいちばん内側の要素を探し、その中央の位置を返す
function centerByLabel(label) {
  return page.evaluate((label) => {
    const deepAll = (root, pred, acc = []) => {
      for (const el of root.querySelectorAll('*')) {
        if (pred(el)) acc.push(el);
        if (el.shadowRoot) deepAll(el.shadowRoot, pred, acc);
      }
      return acc;
    };
    const hits = deepAll(document, (el) => el.textContent.trim() === label || el.getAttribute('aria-label') === label);
    const el = hits.filter((hit) => !hits.some((other) => other !== hit && hit.contains(other)))[0];
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
  }, label);
}
async function clickByLabel(label) {
  const point = await centerByLabel(label);
  if (point) await page.mouse.click(point.x, point.y);
  await wait(500);
}

// 保存したトレースを読み込む
const text = readFileSync(`logs/${PAGE}/trace.json`, 'utf8');
await page.evaluate(async (text) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const timeline = await import('./panels/timeline/timeline.js');
  const panel = timeline.TimelinePanel.TimelinePanel.instance();
  await panel.loadFromFile(new File([text], 'trace.json', { type: 'application/json' }));
  const { TraceBounds } = await import('./services/trace_bounds/trace_bounds.js');
  const bounds = TraceBounds.BoundsManager.instance();
  for (let i = 0; i < 80 && !bounds.state(); i++) await sleep(500);
  if (!bounds.state()) throw new Error('トレースの読み込みが終わりません');
}, text);
await wait(1500);

// 言語の案内と、左の Insights の欄を閉じる。下の欄は、表示範囲のイベントを一覧で出す Event log にする
await clickByLabel("Don’t show again"); // 画面の文字はアポストロフィが ’（U+2019）
await clickByLabel('Hide sidebar');
await clickByLabel('Event log');

// Main のレーンから、Layout の次のフレームの PrePaint 〜 Commit を探し、PrePaint の少し前から 1ms ぶんを表示する
// （DevTools は 1ms より狭い範囲には拡大できない）
const range = await page.evaluate(async () => {
  const timeline = await import('./panels/timeline/timeline.js');
  const { TraceBounds } = await import('./services/trace_bounds/trace_bounds.js');
  const provider = timeline.TimelinePanel.TimelinePanel.instance().getFlameChart().getMainDataProvider();
  const data = provider.timelineData();
  const entries = [];
  for (let i = 0; i < data.entryStartTimes.length; i++) {
    const event = provider.eventByIndex(i);
    if (event) entries.push({ i, name: event.name, ts: event.ts, dur: event.dur ?? 0, tid: event.tid });
  }
  const layout = entries.find((e) => e.name === 'Layout');
  const after = (name, from) => entries.find((e) => e.name === name && e.tid === layout.tid && e.ts > from.ts);
  const prePaint = after('PrePaint', layout);
  const commit = after('Commit', prePaint);
  const min = prePaint.ts - 100;
  const max = min + 1000;
  TraceBounds.BoundsManager.instance().setTimelineVisibleWindow({ min, max, range: max - min }, { shouldAnimate: false });
  return { layout, prePaint, commit, min, max };
});
console.log(JSON.stringify(range));

// PrePaint 〜 Commit を赤枠で囲む。レーンは canvas に描かれているので、同じ位置に枠だけの要素を重ねる
// 窓の幅を変えると位置が変わるので、撮るたびに呼ぶ。返すのは PrePaint の左上と Commit の右端
async function markStages() {
  await wait(1500);
  return page.evaluate(async ({ prePaint, commit, min, max }) => {
    const timeline = await import('./panels/timeline/timeline.js');
    const chart = timeline.TimelinePanel.TimelinePanel.instance().getFlameChart().getMainFlameChart();
    const from = chart.entryIndexToCoordinates(prePaint.i);
    const to = chart.entryIndexToCoordinates(commit.i);
    const canvasWidth = chart.contentElement.querySelector('canvas').getBoundingClientRect().width;
    const right = to.x + (commit.dur / (max - min)) * canvasWidth;
    document.getElementById('__stages')?.remove();
    const box = document.createElement('div');
    box.id = '__stages';
    box.style.cssText =
      `position:fixed;left:${from.x - 5}px;top:${from.y - 5}px;width:${right - from.x + 10}px;height:${17 + 10}px;` +
      'outline:3px solid #d61f1f;pointer-events:none;z-index:10000';
    document.body.appendChild(box);
    return { x: from.x, y: from.y, right };
  }, range);
}

// 1 枚目: Main のレーンだけを切り出す。画面全体だと、記事の幅では文字が小さくなる
const wide = await markStages();
await wait(1000);
await page.screenshot({
  path: `logs/${PAGE}/devtools-main.png`,
  clip: { x: 0, y: wide.y - 94, width: Math.round(wide.right + 90), height: 94 + 17 + 22 },
  captureBeyondViewport: false, // true のままだと、canvas に描かれたレーンが写らない
});
console.log(`wrote logs/${PAGE}/devtools-main.png`);

// 2 枚目: 窓の幅を半分にして、ほかのレーンと Event log も入れて撮る。帯の名前は幅が足りず表示されない
await page.setViewport({ width: 700, height: 640, deviceScaleFactor: 2 });
await wait(1000);
// 幅を狭めると Event log の絞り込みの欄が 2 行になり、最後の行が隠れる。下の欄の見出しを上へ引いて広げる
const header = await centerByLabel('Summary');
await page.mouse.move(600, header.y);
await page.mouse.down();
await page.mouse.move(600, header.y - 50, { steps: 5 });
await page.mouse.up();
await page.mouse.move(600, 630); // 行やタブの上にカーソルを残さない
await markStages();
await wait(1000);
await page.screenshot({ path: `logs/${PAGE}/devtools-performance.png` });
console.log(`wrote logs/${PAGE}/devtools-performance.png`);
await browser.disconnect();
