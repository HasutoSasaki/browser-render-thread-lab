# 使い方: uv run --quiet --with pyobjc-framework-Quartz python3 scripts/window-bounds.py <owner name> [pid ...]
# 指定したアプリ（pid を渡した場合はそのプロセス）の画面上の窓を探し、"窓ID x,y,w,h" を出す
import sys

import Quartz

owner = sys.argv[1]
pids = {int(p) for p in sys.argv[2:]}

wins = Quartz.CGWindowListCopyWindowInfo(Quartz.kCGWindowListOptionOnScreenOnly, Quartz.kCGNullWindowID)
for w in wins:
    if w.get('kCGWindowOwnerName') != owner or w.get('kCGWindowLayer') != 0:
        continue
    if pids and w.get('kCGWindowOwnerPID') not in pids:
        continue
    b = w['kCGWindowBounds']
    if b['Width'] < 300 or b['Height'] < 300:
        continue
    print(f"{w['kCGWindowNumber']} {int(b['X'])},{int(b['Y'])},{int(b['Width'])},{int(b['Height'])}")
    break
else:
    sys.exit(f"window not found: {owner} {sorted(pids)}")
