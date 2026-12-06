#!/usr/bin/env bash
# 使い方: sample5.sh chrome|safari|firefox <記録の名前> <読み込み表示の数>
# pages/spinner-count（読み込み表示）を開き、Main Thread を止めている間に、
# ブラウザの全プロセスと WindowServer を同時に DUR 秒（既定 10 秒）記録する。
# WindowServer は別ユーザーのプロセスなので sudo が要る。sp-run.sh から呼ぶ（sudo の認証は sp-run.sh が済ませておく）
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
root="$(dirname "$here")"
lab="$(dirname "$root")"
port=8790
browser=$1; name="sp-$1-$2"; n=$3; dur=${DUR:-10}
cprof=/tmp/brtl-talk-chrome
fprof=/tmp/brtl-talk-firefox
dir="$root/logs/$name"
if [ -e "$dir" ]; then echo "$dir は既にある。名前を変える"; exit 1; fi
mkdir -p "$dir/raw"

uv run --quiet python3 -m http.server "$port" --directory "$root/pages/spinner-count" >/dev/null 2>&1 &
server=$!
trap 'kill $server 2>/dev/null' EXIT
sleep 1

descendants() { local p; for p in "$@"; do echo "$p"; descendants $(pgrep -P "$p"); done; }

window() {
  for _ in $(seq 10); do
    if o=$(uv run --quiet --with pyobjc-framework-Quartz python3 "$lab/scripts/window-bounds.py" "$@" 2>/dev/null); then
      echo "$o"; return 0
    fi
    sleep 1
  done
  return 1
}

url="http://localhost:$port/?n=$n&delay=8000&block=40000"
case "$browser" in
  safari)
    # 前回のタブを取り違えないよう、毎回 Safari を終了してから開き直す
    osascript -e 'quit app "Safari"'; while pgrep -x Safari >/dev/null; do sleep 1; done; sleep 2
    start=$(date +%s)
    open -a Safari "$url"; sleep 7
    pids=$(pgrep -f "Safari.app|com.apple.WebKit")
    read -r wid region <<<"$(window Safari)" ;;
  chrome)
    if pgrep -f "$cprof" >/dev/null; then echo "前回の Chrome が残っている"; exit 1; fi
    start=$(date +%s)
    open -na "Google Chrome" --args --user-data-dir="$cprof" --no-first-run \
      --window-position=60,60 --window-size=960,760 "$url"; sleep 7
    pids=$(pgrep -f "$cprof")
    read -r wid region <<<"$(window "Google Chrome" $pids)" ;;
  firefox)
    # 専用のプロファイルで開く（初回は Firefox の案内が出るので、先に 1 回開いて閉じておく）。ほかの Firefox が開いていたら止める
    mkdir -p "$fprof"
    if pgrep -x firefox >/dev/null; then echo "Firefox が開いているので中止"; exit 1; fi
    start=$(date +%s)
    open -na Firefox --args -no-remote -profile "$fprof" -width 960 -height 760 "$url"; sleep 7
    pids=$(descendants $(pgrep -f -- "-profile $fprof" | head -1))
    read -r wid region <<<"$(window Firefox $pids)" ;;
esac
echo "=== $name n=$n window=${wid:-none} region=${region:-none}"
if [ -z "${wid:-}" ]; then echo "窓が見つからないので中止"; exit 1; fi
now=$(date +%s); wait_s=$(( 13 - (now - start) )); [ "$wait_s" -gt 0 ] && sleep "$wait_s"
echo "pids=$(echo $pids | wc -w | tr -d ' ') started_at=$(( $(date +%s) - start ))s dur=${dur}s"
screencapture -x -o -l "$wid" "$dir/shot-1.png"; sleep 0.3; screencapture -x -o -l "$wid" "$dir/shot-2.png"
for pid in $pids; do
  sample "$pid" "$dur" -file "$dir/raw/$pid.txt" >/dev/null 2>&1 &
done
sudo -n sample WindowServer "$dur" -file "$dir/raw/WindowServer.txt" >/dev/null 2>&1 &
wait $(jobs -p | grep -v "^$server$") 2>/dev/null
sudo -n chown "$(id -u)" "$dir/raw/WindowServer.txt"
screencapture -x -o -l "$wid" "$dir/shot-3.png"; sleep 0.3; screencapture -x -o -l "$wid" "$dir/shot-4.png"
echo "ended_at=$(( $(date +%s) - start ))s"
[ -s "$dir/raw/WindowServer.txt" ] || echo "WindowServer の記録が無い（sudo の認証が切れた可能性）"
uv run --quiet --with pillow --with numpy python3 "$here/shots.py" "$dir"/shot-[1-4].png
(cd "$root" && node "$lab/scripts/summarize.mjs" "$name" > "$dir/summary.txt" 2>&1)
uv run --quiet python3 "$here/digest.py" "$dir/summary.txt" 3
uv run --quiet python3 "$here/count-func.py" "$dir/raw/WindowServer.txt" 'CA::Render::\w*Animation::apply|AnimationEvaluator'
case "$browser" in
  safari) osascript -e 'quit app "Safari"' ;;
  chrome) pkill -f "$cprof" ;;
  firefox) osascript -e 'quit app "Firefox"'; while pgrep -x firefox >/dev/null; do sleep 1; done ;;
esac
sleep 2
