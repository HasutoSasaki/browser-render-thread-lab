# 使い方: python3 tickcount.py <raw> <dwarf> Compositor — 値の計算の関数を通った回数を数える
import sys, runpy, io, contextlib, re
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    sys.argv = ['symcomp.py'] + sys.argv[1:]
    g = runpy.run_path(__file__.replace('tickcount.py', 'symcomp.py'), run_name='__main__')
P = g['paths']
f = lambda pat: sum(c for p, c in P.items() if re.search(pat, ' / '.join(p)))
print(sys.argv[1].split('/logs/')[1], '合計', sum(P.values()), 'TickAnimations', f(r'AnimationHost::TickAnimations'), 'TransformAnimationCurve::Tick', f(r'TransformAnimationCurve::Tick'))
