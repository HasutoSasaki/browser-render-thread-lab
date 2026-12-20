// 使い方: node scripts/trace-order.mjs [logs/static/trace.json]
// Chrome のトレースから、最初の Layout の直前の ParseHTML から、次のフレームの PrePaint の手前までについて、
// レンダリングの各ステージにあたるイベントを記録が始まった順に出す（時刻は Layout の開始からのマイクロ秒）
import { readFileSync } from 'node:fs';

const PAGE = process.env.PAGE ?? 'static';
const file = process.argv[2] ?? `logs/${PAGE}/trace.json`;
const { traceEvents } = JSON.parse(readFileSync(file, 'utf8'));

const procs = {};
for (const e of traceEvents) {
  if (e.ph !== 'M') continue;
  procs[e.pid] ??= { name: '?', threads: {} };
  if (e.name === 'process_name') procs[e.pid].name = e.args.name;
  if (e.name === 'thread_name') procs[e.pid].threads[e.tid] = e.args.name;
}

// 対象にするイベント名は trace-summary.mjs と同じ
const NAMES = [
  'ParseHTML',
  'UpdateLayoutTree',
  'Layout',
  'PrePaint',
  'Paint',
  'Layerize',
  'Commit',
  'RasterTask',
  'RasterDecoderImpl::DoRasterCHROMIUM',
  'ActivateLayerTree',
  'STEP_GENERATE_COMPOSITOR_FRAME',
  'STEP_SURFACE_AGGREGATION',
  'DirectRenderer::DrawFrame',
  'SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass',
  'SkiaOutputSurfaceImplOnGpu::SwapBuffers',
];

let rendererPid;
let gpuPid;
for (const e of traceEvents) {
  const p = procs[e.pid];
  if (!p) continue;
  if (p.name === 'GPU Process') gpuPid = e.pid;
  if (p.name === 'Renderer' && e.name === 'ParseHTML' && e.args?.beginData?.url?.includes(PAGE + '.html')) rendererPid = e.pid;
}
const gpuTasks = traceEvents.filter(
  (e) => e.pid === gpuPid && e.name === 'GPUTask' && e.args?.data?.renderer_pid === rendererPid,
);
const inRendererGpuTask = (e) =>
  gpuTasks.some((t) => t.tid === e.tid && t.ts <= e.ts && e.ts <= t.ts + t.dur);

const events = [];
for (const e of traceEvents) {
  if (e.pid !== rendererPid && e.pid !== gpuPid) continue;
  if (e.ph !== 'X' && e.ph !== 'B' && e.ph !== 'I' && e.ph !== 'i') continue;
  const name = e.name === 'Graphics.Pipeline' ? e.args?.chrome_graphics_pipeline?.step : e.name;
  if (!NAMES.includes(name)) continue;
  if (name === 'RasterDecoderImpl::DoRasterCHROMIUM' && !inRendererGpuTask(e)) continue;
  events.push({ ts: e.ts, name, thread: `${procs[e.pid].name} / ${procs[e.pid].threads[e.tid] ?? e.tid}` });
}
events.sort((a, b) => a.ts - b.ts);

const layout = events.find((e) => e.name === 'Layout');
const prePaints = events.filter((e) => e.name === 'PrePaint' && e.ts > layout.ts);
const start = events.filter((e) => e.name === 'ParseHTML' && e.ts < layout.ts).at(-1)?.ts ?? layout.ts;
const end = prePaints[1]?.ts ?? Infinity;
for (const e of events) {
  if (e.ts < start || e.ts >= end) continue;
  console.log(`${String(e.ts - layout.ts).padStart(6)}  ${e.thread.padEnd(38)}  ${e.name}`);
}
