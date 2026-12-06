#!/usr/bin/env bash
# 使い方: scripts/run.sh chrome|safari|firefox
# ブラウザでページを開き、Main Thread が止まっている間に、そのブラウザの全プロセスを sample で 3 秒記録する
set -euo pipefail
cd "$(dirname "$0")/.."

browser=$1
url="http://localhost:8787/?delay=6000&block=20000"
dir="logs/$browser"
rm -rf "$dir" && mkdir -p "$dir/raw"

case "$browser" in
  chrome)
    pkill -f brtl-chrome || true; sleep 1
    open -na "Google Chrome" --args --user-data-dir=/tmp/brtl-chrome --no-first-run "$url"
    pattern="brtl-chrome" ;;
  firefox)
    pkill -f brtl-ff || true; sleep 1
    mkdir -p /tmp/brtl-ff
    open -na Firefox --args -no-remote -profile /tmp/brtl-ff "$url"
    pattern="Firefox.app" ;;
  safari)
    open -a Safari "$url"
    pattern="Safari.app|com.apple.WebKit" ;;
  *) echo "unknown browser: $browser" >&2; exit 1 ;;
esac

# delay 6 秒のあと Main Thread が止まる。起動の時間も見て 10 秒待ってから記録を始める
sleep 10
pgrep -f "$pattern" > "$dir/pids.txt"
ps -o pid,%cpu,comm,args -p "$(paste -sd, "$dir/pids.txt")" > "$dir/ps.txt"
# スレッドごとの CPU 使用率（ps -M）。止まっている Main Thread は 100% 近くになるはず
while read -r pid; do ps -M -p "$pid"; echo; done < "$dir/pids.txt" > "$dir/threads.txt"

while read -r pid; do
  sample "$pid" 3 -file "$dir/raw/$pid.txt" >/dev/null 2>&1 &
done < "$dir/pids.txt"
wait

node scripts/summarize.mjs "$browser" > "$dir/summary.txt"
echo "wrote $dir/summary.txt"
