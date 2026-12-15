"""Собирает слои рига «ножки в сетке» из листа Gemini (сетка 2x2: ноги вместе -> всё шире).

Слои кладутся в layers_feet:
  1_idle.png — ноги вместе (когда молчишь);
  2_talk.png — лента из 6 кадров 1-2-3-4-3-2: ноги раздвигаются и сдвигаются (когда говоришь).

Запуск:  python build_rig_feet.py
"""
import tempfile
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from remove_bg import save
from remove_bg_art import cutout

HERE = Path(__file__).parent.parent   # корень проекта
SHEET = HERE / "sources" / "Gemini_Generated_Image_uap9v9uap9v9uap9.jpeg"
OUT = HERE / "layers_feet"
CELL = 1024
SCALE = 1.5
ORDER = [0, 1, 2, 3, 2, 1]


def big(rgba):
    a = rgba[..., 3:] / 255.0
    pre = np.dstack([rgba[..., :3] * a, rgba[..., 3]])
    pre = cv2.resize(pre, None, fx=SCALE, fy=SCALE, interpolation=cv2.INTER_LANCZOS4)
    a = np.clip(pre[..., 3:], 0, 255) / 255.0
    return np.dstack([np.clip(np.where(a > 0.004, pre[..., :3] / np.maximum(a, 0.004), 0), 0, 255), a * 255.0])


def build():
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    sheet = Image.open(SHEET).convert("RGB")
    cells = []
    with tempfile.TemporaryDirectory() as tmp:
        for i in range(4):
            r, c = divmod(i, 2)
            path = Path(tmp) / f"{i}.png"
            sheet.crop((c * CELL, r * CELL, (c + 1) * CELL, (r + 1) * CELL)).save(path)
            cell = cutout(path)
            cell[:12, :, 3] = 0      # у нижнего ряда сверху торчит обрез ног из верхнего ряда
            cells.append(big(cell))
    save(cells[0], OUT / "1_idle.png")
    save(np.hstack([cells[i] for i in ORDER]), OUT / "2_talk.png")
    (OUT / "offsets.json").write_text("{}", encoding="utf-8")
    for i, cell in enumerate(cells):
        ys, xs = np.where(cell[..., 3] > 128)
        print(f"кадр {i + 1}: x {xs.min()}..{xs.max()}, y {ys.min()}..{ys.max()}")
    for f in sorted(OUT.glob("*.png")):
        print(f.name, Image.open(f).size)


if __name__ == "__main__":
    build()
