# 使い方: python3 digest.py <summary.txt> [min_busy]
# summarize.mjs の出力から、待ち状態でなかった回数が min_busy 以上のスレッドだけを、プロセスごとに 1 行ずつ出す
import re
import sys

min_busy = int(sys.argv[2]) if len(sys.argv) > 2 else 3
proc, rows = None, []
out = []

def flush():
    if proc and rows:
        out.append(proc)
        out.extend(rows)

for line in open(sys.argv[1], encoding='utf-8'):
    if line.startswith('## '):
        flush()
        proc, rows = line.rstrip(), []
        continue
    m = re.match(r'^\s+(\d+)/(\d+)\s+(.*)$', line)
    if m and int(m.group(1)) >= min_busy:
        rows.append(f'   {m.group(1):>5}/{m.group(2):<5} {m.group(3)}')
flush()
print('\n'.join(out) if out else '(待ち状態でないスレッドは無かった)')
