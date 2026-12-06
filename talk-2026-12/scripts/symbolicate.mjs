// 使い方: node symbolicate.mjs <sample出力> <スレッド名の一部> [最小回数=3] [最大行数=120]
// sample の出力のうち `???  (in XUL)  load address X + 0xOFF` の行を、
// Mozilla の公開シンボルサーバ（symbolication.services.mozilla.com）で関数名に直して、指定スレッドの木を出す。
// 送るのは「モジュール名・ビルドの識別子（UUID）・オフセット」だけ。
import { readFileSync } from 'node:fs';

const [file, name, minCount = '3', maxLines = '120'] = process.argv.slice(2);
const text = readFileSync(file, 'utf8');
const lines = text.split('\n');

// Binary Images から XUL の UUID を取る（Breakpad の debug id は UUID のハイフンを除いて末尾に 0）
const img = text.match(/\+?XUL \(.*?\) <([0-9A-F-]+)>/);
if (!img) throw new Error('XUL の UUID が見つかりません');
const debugId = img[1].replace(/-/g, '') + '0';

const THREAD = /^\s+(\d+)\s+Thread_(\d+)(.*)$/;
const block = [];
let on = false;
for (const l of lines) {
  if (l.startsWith('Total number in stack')) break;
  const t = l.match(THREAD);
  if (t) { if (on) break; if (t[3].includes(name)) { on = true; block.push(l); } continue; }
  if (on) block.push(l);
}
if (!block.length) throw new Error(`スレッドが見つかりません: ${name}`);

const XUL = /\?\?\?\s+\(in XUL\)\s+load address 0x[0-9a-f]+ \+ (0x[0-9a-f]+)/;
const offsets = [...new Set(block.map((l) => l.match(XUL)?.[1]).filter(Boolean))];

const res = await fetch('https://symbolication.services.mozilla.com/symbolicate/v5', {
  method: 'POST',
  headers: { 'content-type': 'application/json', 'user-agent': 'sample-symbolicate-script' },
  // 戻りアドレスなので 1 引いて、呼び出し命令のある関数として引く
  body: JSON.stringify({ jobs: [{ memoryMap: [['XUL', debugId]], stacks: [offsets.map((o) => [0, Number(o) - 1])] }] }),
});
if (!res.ok) throw new Error(`symbolication API: ${res.status} ${await res.text()}`);
const json = await res.json();
const job = json.results[0];
console.log(`# debug id ${debugId} / found_modules: ${JSON.stringify(job.found_modules)}`);
const names = new Map(offsets.map((o, i) => [o, job.stacks[0][i].function ?? `??? ${o}`]));

let n = 0;
for (const l of block) {
  const m = l.match(/^(\s+(?:[+!|:]\s+)*)(\d+)\s+(.*)$/);
  if (!m) continue;
  if (Number(m[2]) < Number(minCount)) continue;
  const off = l.match(XUL)?.[1];
  const label = off ? `${names.get(off)}  (XUL)` : m[3].replace(/\s+\[0x[0-9a-f]+\]$/, '').replace(/\s+\+ \d+$/, '');
  const depth = Math.floor(m[1].length / 2);
  console.log(`${' '.repeat(Math.min(depth, 40))}${m[2]} ${label}`.slice(0, 230));
  if (++n >= Number(maxLines)) { console.log('...'); break; }
}
