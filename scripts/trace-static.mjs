// 使い方: scripts/trace-static.sh から呼ぶ
// --remote-debugging-port=9333 で起動した Chrome につなぎ、static.html の再読み込みを
// DevTools の Performance パネルと同じカテゴリで記録して logs/static/trace.json に保存する
import { mkdirSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const PAGE = process.env.PAGE ?? 'static';

const browser = await puppeteer.connect({ browserURL: 'http://localhost:9333' });
const pages = await browser.pages();
const page = pages.find((p) => p.url().includes(`${PAGE}.html`)) ?? pages[0];
await page.bringToFront();
// 起動後の最初の読み込み直しだけ、Layout から最初の Paint までが 0.1〜0.6 秒空いた。記録の前に 1 回読み込み直しておく
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 1500));

mkdirSync(`logs/${PAGE}`, { recursive: true });
await page.tracing.start({
  path: `logs/${PAGE}/trace.json`,
  screenshots: true,
  categories: [
    '-*',
    'devtools.timeline',
    'disabled-by-default-devtools.timeline',
    'disabled-by-default-devtools.timeline.frame',
    'disabled-by-default-devtools.timeline.stack',
    'disabled-by-default-devtools.screenshot',
    'v8.execute',
    'blink.user_timing',
    'latencyInfo',
    'disabled-by-default-v8.cpu_profiler',
    'disabled-by-default-devtools.timeline.invalidationTracking',
    'disabled-by-default-blink.debug.layout',
    'disabled-by-default-cc.debug',
    // カテゴリ名は 1 つずつ渡す。'cc,benchmark,viz,gpu' と 1 つの文字列にすると、その名前のカテゴリを探して何も記録されない
    'cc',
    'benchmark',
    'viz',
    'gpu',
  ],
});
await page.reload({ waitUntil: 'load' });
await new Promise((r) => setTimeout(r, 1500));
await page.tracing.stop();
console.log(`wrote logs/${PAGE}/trace.json`);
await browser.disconnect();
