// 使い方: node scripts/summarize.mjs <browser>
// logs/<browser>/raw/*.txt（sample の出力）を読み、プロセスごとに「動いていたスレッド」を出す
import { readdirSync, readFileSync } from 'node:fs';

const browser = process.argv[2];
const dir = `logs/${browser}/raw`;

// 待ち状態のシステムコール。葉がこれならそのサンプルは「待っていた」と数える
const IDLE = new Set([
  '__psynch_cvwait', '__psynch_mutexwait', 'kevent64', 'kevent', 'kevent_qos', 'kevent_id',
  'mach_msg2_trap', 'mach_msg_trap', '__workq_kernreturn', '__semwait_signal', 'semaphore_wait_trap',
  '__select', 'poll', '__ulock_wait', '__ulock_wait2', 'read', '__sigsuspend', 'start_wqthread',
  '__recvfrom', '__accept', 'thread_start', 'semaphore_timedwait_trap', 'swtch_pri', '__recvmsg',
]);
// レンダリングに関係しそうなフレーム名
const KEYWORDS = /Animat|Composit|cc::|viz::|Raster|Draw|Paint|Layer|WebRender|wr_|CA::|CoreAnimation|v8::|JSC::|RunLoop|Scroll|Frame|Tile|Skia|Sk[A-Z]|Metal|MTL|IOSurface|Display/;

const THREAD_RE = /^\s+(\d+)\s+Thread_(\d+)(?::\s*(.*?))?(?:\s+DispatchQueue_\d+:\s*(.*?)\s+\(serial\))?\s*$/;
const FRAME_RE = /^(\s+(?:[+!|:]\s+)*)(\d+)\s+(.*?)\s+\(in ([^)]+)\)/;

for (const file of readdirSync(dir).sort()) {
  const text = readFileSync(`${dir}/${file}`, 'utf8');
  const name = text.match(/^Analysis of sampling (.*?) \(pid/m)?.[1] ?? file;
  const threads = [];
  let cur = null;
  let prev = null;
  for (const line of text.split('\n')) {
    if (line.startsWith('Total number in stack')) break; // ここから先は sample 自身の集計
    const t = line.match(THREAD_RE);
    if (t) {
      if (prev) cur.leaves.push(prev);
      cur = { total: Number(t[1]), name: t[3] || t[4] || '', leaves: [], hits: new Set() };
      threads.push(cur);
      prev = null;
      continue;
    }
    if (!cur) continue;
    const f = line.match(FRAME_RE);
    if (!f) continue;
    const frame = { depth: f[1].length, count: Number(f[2]), sym: f[3], lib: f[4] };
    if (KEYWORDS.test(frame.sym)) cur.hits.add(frame.sym);
    // 前の行より深くならなければ前の行は葉
    if (prev && frame.depth <= prev.depth) cur.leaves.push(prev);
    prev = frame;
  }
  if (prev && cur) cur.leaves.push(prev);

  for (const th of threads) {
    th.idle = th.leaves.filter((l) => IDLE.has(l.sym)).reduce((s, l) => s + l.count, 0);
    th.busy = th.total - th.idle;
  }
  const busy = threads.filter((th) => th.busy > 0).sort((a, b) => b.busy - a.busy);

  console.log(`## ${name} (${file.replace('.txt', '')})  threads=${threads.length}`);
  if (busy.length === 0) { console.log('  (all idle)\n'); continue; }
  for (const th of busy) {
    console.log(`  ${String(th.busy).padStart(5)}/${String(th.total).padEnd(5)} ${th.name || '(unnamed)'}`);
    const top = th.leaves.filter((l) => !IDLE.has(l.sym)).sort((a, b) => b.count - a.count).slice(0, 3);
    for (const l of top) console.log(`           ${String(l.count).padStart(5)} ${l.sym}  (${l.lib})`);
    const hits = [...th.hits].slice(0, 8);
    if (hits.length) console.log(`           hits: ${hits.join(' | ')}`);
  }
  console.log();
}
