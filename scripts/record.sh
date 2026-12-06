#!/usr/bin/env bash
# 使い方: scripts/record.sh chrome|safari|firefox
# Main Thread が止まっている間のブラウザの窓を約 4 秒ぶん連続で撮り、GIF にする（青が動き、赤・緑とカウンターが止まっていれば成功）
# 窓の番号（window id）で撮るため、他の窓が重なっていてもその窓だけが写る
set -euo pipefail
cd "$(dirname "$0")/.."

browser=$1
url="http://localhost:8787/?delay=6000&block=20000"
dir="logs/$browser"; frames="$dir/frames"; rm -rf "$frames"; mkdir -p "$frames"
# 窓が出るまで最大 10 秒待つ
window() {
  for _ in $(seq 10); do
    if out=$(uv run --quiet --with pyobjc-framework-Quartz python3 scripts/window-bounds.py "$@" 2>/dev/null); then
      echo "$out"; return 0
    fi
    sleep 1
  done
  echo "window not found: $*" >&2; return 1
}

case "$browser" in
  chrome)
    pkill -f brtl-chrome || true; sleep 1
    open -na "Google Chrome" --args --user-data-dir=/tmp/brtl-chrome --no-first-run \
      --window-position=785,-1410 --window-size=960,640 "$url"; sleep 3
    # 普段の Chrome の窓と区別するため、このプロファイルのプロセスが持つ窓だけを探す
    read -r wid region <<<"$(window "Google Chrome" $(pgrep -f brtl-chrome))" ;;
  firefox)
    pkill -f brtl-ff || true; sleep 1
    open -na Firefox --args -no-remote -profile /tmp/brtl-ff -width 960 -height 640 "$url"; sleep 3
    read -r wid region <<<"$(window Firefox $(pgrep -f brtl-ff))" ;;
  safari)
    open -a Safari "$url"; sleep 2
    # 見えていない窓（別の Space）だとブラウザが描画を止めるため、前面に出して今見えているディスプレイに置く
    osascript -e 'tell application "Safari" to activate' \
      -e 'tell application "Safari" to set bounds of front window to {785, -1410, 1745, -770}'
    read -r wid region <<<"$(window Safari)" ;;
  *) echo "unknown browser: $browser" >&2; exit 1 ;;
esac
echo "window=$wid region=$region"

sleep 4   # ページを開いてから 7 秒後（止め始めて約 1 秒後）に撮り始める
# screencapture 1 回に 0.3 秒ほどかかるため、0.125 秒おきに裏で起動して約 8fps にする
for i in $(seq 0 31); do
  screencapture -x -l "$wid" "$(printf '%s/%03d.png' "$frames" "$i")" &
  sleep 0.125
done
wait
# 撮れなかった回があると番号が飛ぶため、詰め直す（ffmpeg は番号が飛んだところで止まる）
i=0
for f in "$frames"/*.png; do
  mv "$f" "$(printf '%s/%03d.png' "$frames" "$i")"
  i=$((i + 1))
done
echo "frames=$i"

# Retina では画像が窓の 2 倍の大きさになるため、倍率を求めてから左上 960x640 ぶんだけを切り出し、幅 800 に縮める
IFS=, read -r _ _ w _ <<<"$region"
pw=$(sips -g pixelWidth "$frames/000.png" | awk '/pixelWidth/{print $2}')
scale=$(( (pw + w / 2) / w ))
ffmpeg -y -loglevel error -framerate "$(( i / 4 ))" -i "$frames/%03d.png" \
  -vf "crop=min(iw\,$((960 * scale))):min(ih\,$((640 * scale))):0:0,scale=800:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse" \
  "$dir/blocked.gif"
rm -rf "$frames"
echo "wrote $dir/blocked.gif"
