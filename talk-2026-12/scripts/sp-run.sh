#!/usr/bin/env bash
# 使い方: sp-run.sh
# Chrome・Safari・Firefox で、読み込み表示 0・200・1 を 2 巡、ブラウザの全プロセスと WindowServer を同時に sample する（約 20 分）。
# 最初に sudo のパスワードを 1 回聞く。測っている間は画面が消えないようにする
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
sudo -v || exit 1
( while true; do sudo -n true; sleep 60; done ) &
keep=$!
trap 'kill $keep 2>/dev/null' EXIT
caffeinate -dimsu bash -c '
  for r in 1 2; do
    for b in chrome safari firefox; do
      for n in 0 200 1; do "'"$here"'/sample5.sh" $b "n$n-$r" $n; done
    done
  done' 2>&1 | tee "$(dirname "$here")/logs/run-sp.log"
echo "終わりました"
