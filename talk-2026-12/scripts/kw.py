import sys, runpy, io, contextlib, re, collections
buf = io.StringIO()
with contextlib.redirect_stdout(buf):
    sys.argv = ['symcomp.py'] + sys.argv[1:]
    g = runpy.run_path(__file__.replace('kw.py', 'symcomp.py'), run_name='__main__')
paths = g['paths']
keys = {'アニメーションを進める (TickAnimations/Animate)': r'TickAnimations|::Animate\(|AnimationHost', '絵を出す (SubmitCompositorFrame/DrawLayers)': r'SubmitCompositorFrame|DrawLayers|PrepareToDraw', '絵を出さない (DidNotProduceFrame)': r'DidNotProduceFrame', 'Main を待つ (WaitingOnMain)': r'WaitingOnMain', '入力 (Input)': r'[Ii]nput'}
res = {k: sum(c for p, c in paths.items() if re.search(v, ' / '.join(p))) for k, v in keys.items()}
print(sys.argv[1].split('/logs/')[1], '合計', sum(paths.values()), res)
