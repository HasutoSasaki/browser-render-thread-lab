#!/usr/bin/env bash
# 使い方: scripts/run-windowserver-compare.sh
# Safari で「transform のアニメーションが動いているページ（Main Thread は停止中）」と
# 「同じアニメーションを 300 個動かすページ」「何も動かない静止ページ」を順に開き、それぞれの間の WindowServer を sample で 3 秒ずつ記録する。
# WindowServer は画面上の全部の窓を合成しているため、アニメーションの有無で差が出るかを比べるのが目的。
# WindowServer は別ユーザーのプロセスなので sudo が要る（最初にパスワードを聞かれる）。
# 開いたタブは閉じない（ターミナルから AppleScript で Safari を操作すると許可待ちで止まったため）。終わったら手で閉じる。
# 記録先は logs/windowserver/（scripts/run.sh は logs/safari を作り直すので、別の場所に置く）
set -euo pipefail
cd "$(dirname "$0")/.."

out=logs/windowserver; mkdir -p "$out"
anim="http://localhost:8787/?delay=3000&block=12000"
many="http://localhost:8787/many.html?n=300&delay=3000&block=12000"   # transform のアニメーションを 300 個
static="http://localhost:8787/static.html"
curl -s -o /dev/null --max-time 2 "$static" || { echo "http://localhost:8787 が応答しません。scripts/serve.sh を先に起動してください" >&2; exit 1; }

sudo -v

record() {  # record <ラベル> <URL>
  open -a Safari "$2"   # 新しいタブで開き、Safari を前面に出す
  sleep 6   # アニメーションのページは、読み込みの 3 秒後から 12 秒間 Main Thread が止まる
  sudo sample WindowServer 3 -file "$out/$1.txt" >/dev/null
  sudo chown "$(id -u)" "$out/$1.txt"
  echo "wrote $out/$1.txt"
  sleep 2
}

record anim-1 "$anim"
record static-1 "$static"
record many-1 "$many"
record anim-2 "$anim"
record static-2 "$static"
record many-2 "$many"

{ date '+%Y-%m-%d %H:%M'; sw_vers | tr '\n' ' '; echo; echo "safari: $(defaults read /Applications/Safari.app/Contents/Info.plist CFBundleShortVersionString)"; } > "$out/ENV.txt"
echo done
