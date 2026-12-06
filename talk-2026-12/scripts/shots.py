# 使い方: uv run --quiet --with pillow --with numpy python3 shots.py a.png b.png c.png
# sample の前後に撮った窓の画像を比べ、記録している間もアニメーションが画面で動いていたかを確かめる
import sys

import numpy as np
from PIL import Image

imgs = [np.asarray(Image.open(p).convert('RGB')).astype(np.int32) for p in sys.argv[1:]]
counts = []
for a, b in zip(imgs, imgs[1:]):
    if a.shape != b.shape:
        counts.append(-1)
        continue
    counts.append(int((np.abs(a - b).sum(axis=2) >= 6).sum()))
print(f'screen: changed_pixels={counts} -> {"画面で変化あり" if max(counts) >= 100 else "画面で変化なし"}')
