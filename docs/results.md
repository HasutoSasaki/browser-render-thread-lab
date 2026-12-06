# 結果と読み方

## 発表で使った数字

| | 値を計算していた場所 | 数えた関数 | 0 個 | 1 個 |
|---|---|---|---|---|
| Chrome 158 | Renderer の `Compositor` | `gfx::TransformAnimationCurve::Tick` | 0・0 | 2・1 |
| Firefox 161 | GPU プロセスの `WRRenderBackend#0` | `CompositorAnimationStorage::SampleAnimations` | 0・0 | 2・6 |
| Safari 27.2 | macOS の `WindowServer`（Core Animation） | `CA::Render::AnimationEvaluator` など | 0・0 | 11・9 |

## 読み方

- 2 つの数字は 1 回目と 2 回目
- 回数は、関数が呼ばれた回数ではない。`sample` は 1ms ごとに記録するので、10 秒で約 1 万回の記録のうち、その関数を実行していた回数
- 回数は少ないが、2 回とも回したときだけ出た
- 版が変わると結果も変わる。Safari 27.3 beta のリリースノートには、`steps()` なども Safari 本体のプロセス側で計算するようになるとあるが、27.3 では測っていない

## steps() の場合

`talk-2026-12/pages/demo-looks/index.html` の `steps(12)` で回す読み込み表示は、Safari 27.2 では Core Animation に渡されず、Main Thread を止めると Safari だけ止まります。録画は `talk-2026-12/videos/` にあり、`*-linear.mp4` が `linear`、`*-steps.mp4` が `steps(12)` です。
