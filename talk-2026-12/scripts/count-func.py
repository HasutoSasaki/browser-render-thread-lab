# 使い方: python3 count-func.py <sample の出力> <関数名の正規表現>
# Call graph の中で、正規表現に合う関数が出たサンプルの数を、スレッドごとに数える。
# 合う関数が入れ子で何段も出るときは、いちばん外側の行の回数だけを足す（同じサンプルを二重に数えないため）
import re
import sys

path, pattern = sys.argv[1], re.compile(sys.argv[2])
THREAD = re.compile(r'^\s+(\d+)\s+Thread_\d+(.*)$')
LINE = re.compile(r'^(\s+(?:[+!|:]\s+)*)(\d+)\s+(.*)$')

counts, totals, thread = {}, {}, None
matched_depths = []
in_graph = False
for line in open(path, encoding='utf-8', errors='replace'):
    if line.startswith('Call graph:'):
        in_graph = True
        continue
    if not in_graph:
        continue
    if line.startswith('Total number in stack'):
        break
    t = THREAD.match(line)
    if t:
        thread = t.group(2).strip(' :') or '(no name)'
        totals[thread] = int(t.group(1))
        counts.setdefault(thread, 0)
        matched_depths = []
        continue
    m = LINE.match(line)
    if not m or thread is None:
        continue
    depth = len(m.group(1))
    while matched_depths and matched_depths[-1] >= depth:
        matched_depths.pop()
    if pattern.search(m.group(3)):
        if not matched_depths:
            counts[thread] += int(m.group(2))
        matched_depths.append(depth)

hits = {k: v for k, v in counts.items() if v}
print('WindowServer 関数: ' + (', '.join(f'{k} {v}/{totals[k]}' for k, v in hits.items()) if hits else '出なかった'))
