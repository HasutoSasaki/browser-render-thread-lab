#!/usr/bin/env bash
# 使い方: scripts/trace-static.sh [ページ名（既定は static）]
# 別プロファイルの Chrome をリモートデバッグ付きで開き、static.html の読み込みをトレースして logs/static/trace.json に保存する
set -euo pipefail
export PAGE="${1:-static}"
cd "$(dirname "$0")/.."

pkill -f brtl-chrome || true; sleep 1
open -na "Google Chrome" --args --user-data-dir=/tmp/brtl-chrome --no-first-run --remote-debugging-port=9333 --remote-allow-origins='*' \
  --window-position="${WINDOW_POS:-785,-1410}" --window-size=1200,800 "http://localhost:8787/${PAGE}.html"
for _ in $(seq 20); do curl -s http://localhost:9333/json/version >/dev/null && break; sleep 0.5; done
node scripts/trace-static.mjs
