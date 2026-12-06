#!/usr/bin/env bash
# 使い方: scripts/shots.sh chrome|safari|firefox
# Main Thread が止まっている間に、ブラウザの窓を 0.7 秒おきに 2 回撮る（青が動き、赤が止まっていれば成功）
set -euo pipefail
cd "$(dirname "$0")/.."

browser=$1
url="http://localhost:8787/?delay=6000&block=20000"
dir="logs/$browser"; mkdir -p "$dir"
region="0,0,960,640"; window=""

case "$browser" in
  chrome)
    pkill -f brtl-chrome || true; sleep 1
    open -na "Google Chrome" --args --user-data-dir=/tmp/brtl-chrome --no-first-run \
      --window-position=0,0 --window-size=960,640 "$url" ;;
  firefox)
    pkill -f brtl-ff || true; sleep 1
    open -na Firefox --args -no-remote -profile /tmp/brtl-ff -width 960 -height 640 "$url" ;;
  safari)
    open -a Safari "$url"; sleep 2
    # Safari は窓の番号で撮る（他の窓が重なっていてもその窓だけが写る）
    wid=$(osascript -e 'tell application "Safari" to get id of front window')
    region=""; window="-l $wid" ;;
  *) echo "unknown browser: $browser" >&2; exit 1 ;;
esac

sleep 9
# shellcheck disable=SC2086
screencapture -x ${region:+-R "$region"} ${window:-} "$dir/shot-1.png"
sleep 0.7
# shellcheck disable=SC2086
screencapture -x ${region:+-R "$region"} ${window:-} "$dir/shot-2.png"
echo "wrote $dir/shot-1.png $dir/shot-2.png"
