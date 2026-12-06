#!/usr/bin/env bash
# 使い方: scripts/run-windowserver.sh
# Safari でページを開き、Main Thread が止まっている間に WindowServer を sample で 3 秒記録する
# WindowServer は別ユーザーのプロセスなので sudo が要る（パスワードを聞かれる）
set -euo pipefail
cd "$(dirname "$0")/.."

mkdir -p logs/safari/raw
sudo -v
open -a Safari "http://localhost:8787/?delay=6000&block=20000"
sleep 10
sudo sample WindowServer 3 -file logs/safari/raw/WindowServer.txt >/dev/null
sudo chown "$(id -u)" logs/safari/raw/WindowServer.txt
node scripts/summarize.mjs safari > logs/safari/summary.txt
echo "wrote logs/safari/raw/WindowServer.txt"
