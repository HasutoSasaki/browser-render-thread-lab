# 使い方: python3 symcomp.py <sample raw file> <dwarf path> <thread name>
# 指定スレッドの呼び出し木を読み、Google Chrome Framework のアドレスを atos で関数名に直し、
# 待ち（kevent64）以外で終わる呼び出しの道筋を、回数の多い順に出す
import re, subprocess, sys, collections
raw, dwarf, tname = sys.argv[1:4]
lines = open(raw, encoding='utf-8', errors='replace').read().split('\n')
load = None
for l in lines:
    m = re.search(r'(0x[0-9a-f]+) -\s+0x[0-9a-f]+ \+com\.google\.Chrome\.framework ', l)
    if m: load = m.group(1)
sec, on = [], False
for l in lines:
    if re.match(r'^    \d+ Thread_\d+: ' + re.escape(tname) + r'$', l): on = True; continue
    if on and re.match(r'^    \d+ Thread_', l): break
    if on:
        if not l.strip() or not l.startswith('    +'): 
            if sec and not l.startswith('    +'): break
            continue
        sec.append(l)
addrs = sorted({m.group(1) for l in sec if 'Google Chrome Framework' in l for m in [re.search(r'\[(0x[0-9a-f]+)\]', l)] if m})
out = subprocess.run(['atos', '-arch', 'arm64', '-o', dwarf, '-l', load] + addrs, capture_output=True, text=True).stdout.strip().split('\n')
sym = {a: re.sub(r'\(in Google Chrome Framework\)\s*', '', s).strip() for a, s in zip(addrs, out)}
def short(name):
    name = re.sub(r'\s*\(.*?\.(cc|h|mm|c):\d+\)$', lambda m: ' ' + m.group(0).strip(), name)
    return name
nodes = []
for l in sec:
    m = re.match(r'^(    \+[ +!:|]*?)(\d+) (.*)$', l)
    if not m: continue
    depth, cnt, rest = len(m.group(1)), int(m.group(2)), m.group(3)
    a = re.search(r'\[(0x[0-9a-f]+)\]', rest)
    if 'Google Chrome Framework' in rest and a: name = sym[a.group(1)]
    else: name = re.sub(r'\s+\+ \d+\s+\[0x[0-9a-f]+\]$', '', rest).strip()
    nodes.append((depth, cnt, name))
paths = collections.Counter()
stack = []
for i, (d, c, n) in enumerate(nodes):
    while stack and stack[-1][0] >= d: stack.pop()
    stack.append((d, n))
    nd = nodes[i+1][0] if i + 1 < len(nodes) else -1
    if nd <= d:  # 葉
        if 'kevent64' in n: continue
        paths[tuple(x[1] for x in stack)] += c
total = sum(paths.values())
print(f'# {raw}  load={load}  busy={total}')
for p, c in paths.most_common(12):
    print(f'\n{c} 回')
    for n in p[2:]:
        print('   ', n[:160])
