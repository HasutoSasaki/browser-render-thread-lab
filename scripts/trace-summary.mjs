// 使い方: node scripts/trace-summary.mjs [logs/static/trace.json]
// Chrome のトレースから、レンダリングの各ステージにあたるイベントを「プロセス / スレッド」ごとに数えて出す
import { readFileSync } from 'node:fs';

const PAGE = process.env.PAGE ?? 'static';
const file = process.argv[2] ?? `logs/${PAGE}/trace.json`;
const { traceEvents } = JSON.parse(readFileSync(file, 'utf8'));

// プロセス名・スレッド名はメタデータイベント（ph: "M"）に入っている
const procs = {};
for (const e of traceEvents) {
  if (e.ph !== 'M') continue;
  procs[e.pid] ??= { name: '?', threads: {} };
  if (e.name === 'process_name') procs[e.pid].name = e.args.name;
  if (e.name === 'thread_name') procs[e.pid].threads[e.tid] = e.args.name;
}

// 数えるイベント名と、対応する RenderingNG のステージ名
const STAGES = {
  ParseHTML: 'Parse',
  UpdateLayoutTree: 'Style',
  Layout: 'Layout',
  PrePaint: 'Pre-paint',
  Paint: 'Paint',
  Layerize: 'Layerize',
  Commit: 'Commit',
  RasterTask: 'Raster',
  'RasterDecoderImpl::DoRasterCHROMIUM': 'Raster',
  ActivateLayerTree: 'Activate',
  STEP_GENERATE_COMPOSITOR_FRAME: 'Activate',
  STEP_SURFACE_AGGREGATION: 'Aggregate',
  'DirectRenderer::DrawFrame': 'Draw',
  'SkiaOutputSurfaceImplOnGpu::FinishPaintRenderPass': 'Draw',
  'SkiaOutputSurfaceImplOnGpu::SwapBuffers': 'Draw',
};

// static.html を表示している Renderer と GPU プロセスだけを対象にする
let rendererPid;
let gpuPid;
for (const e of traceEvents) {
  const p = procs[e.pid];
  if (!p) continue;
  if (p.name === 'GPU Process') gpuPid = e.pid;
  if (p.name === 'Renderer' && e.name === 'ParseHTML' && e.args?.beginData?.url?.includes(PAGE + '.html')) rendererPid = e.pid;
}

// GPU プロセスはブラウザの UI のラスタも実行する。
// static.html の Renderer から頼まれた GPUTask（args.data.renderer_pid が一致するもの）の区間を集めておく
const gpuTasks = traceEvents.filter(
  (e) => e.pid === gpuPid && e.name === 'GPUTask' && e.args?.data?.renderer_pid === rendererPid,
);
const inRendererGpuTask = (e) =>
  gpuTasks.some((t) => t.tid === e.tid && t.ts <= e.ts && e.ts <= t.ts + t.dur);

const rows = {};
for (const e of traceEvents) {
  if (e.pid !== rendererPid && e.pid !== gpuPid) continue;
  if (e.ph !== 'X' && e.ph !== 'B' && e.ph !== 'I' && e.ph !== 'i') continue;
  // Graphics.Pipeline は、どの工程かが args の step に入っている
  const name = e.name === 'Graphics.Pipeline' ? e.args?.chrome_graphics_pipeline?.step : e.name;
  if (!(name in STAGES)) continue;
  if (name === 'RasterDecoderImpl::DoRasterCHROMIUM' && !inRendererGpuTask(e)) continue;
  const p = procs[e.pid];
  const key = `${p.name} / ${p.threads[e.tid] ?? e.tid}`;
  rows[key] ??= {};
  rows[key][name] = (rows[key][name] ?? 0) + 1;
}

for (const [thread, counts] of Object.entries(rows).sort()) {
  console.log(`## ${thread}`);
  for (const name of Object.keys(STAGES)) {
    if (name in counts) console.log(`  ${String(counts[name]).padStart(3)}  ${name}  (${STAGES[name]})`);
  }
}
