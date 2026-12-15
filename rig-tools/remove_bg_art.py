"""Убирает пурпурный фон (#FF00FF) с рисунка, в котором есть свои розовые и фиолетовые цвета.

В отличие от remove_bg.py фоном считается только пурпурный, соединённый с краем кадра,
плюс мелкие просветы (между пальцами, в ячейках сетки). Розовый отсвет на контуре убирается.

Запуск:  python remove_bg_art.py вход.jpg выход.png
"""
import sys

import cv2
import numpy as np
from PIL import Image

from build_rig_psy import grow, key, layer
from remove_bg import save

MAGENTA = np.float32([255, 0, 255])


def cutout(src) -> np.ndarray:
    rgb = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
    col, a = key(rgb)
    m = np.minimum(rgb[..., 0], rgb[..., 2]) - rgb[..., 1]
    # Просветы, которые key() не признал фоном: ярко-пурпурная сердцевина.
    pocket = grow((m > 130) & (a > 0.5), 3)
    a = np.where(pocket, np.minimum(a, 1 - np.clip((m - 20) / 215, 0, 1)), a).astype(np.float32)
    aa = a[..., None]
    col = np.where(pocket[..., None], np.clip((rgb - (1 - aa) * MAGENTA) / np.maximum(aa, 0.01), 0, 255), col)
    # Розовый отсвет на контуре: убираем оттенок, сам контур остаётся непрозрачным.
    spill = np.clip(np.minimum(col[..., 0], col[..., 2]) - col[..., 1], 0, None)
    col[..., 0] -= spill
    col[..., 2] -= spill
    return layer(col, a)


if __name__ == "__main__":
    save(cutout(sys.argv[1]), sys.argv[2])
    print(f"{sys.argv[2]}: готово")
