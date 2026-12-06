#!/usr/bin/env bash
# index.html を http://localhost:8787/ で配る
cd "$(dirname "$0")/.." && exec python3 -m http.server 8787
