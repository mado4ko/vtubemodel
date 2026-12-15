"""Убирает пурпурный фон (#FF00FF) и сохраняет PNG с прозрачностью.

Запуск:  python remove_bg.py вход.jpeg выход.png
"""
import sys

import numpy as np
from PIL import Image

LO, HI = 20.0, 235.0  # пороги «пурпурности»: ниже LO — персонаж, выше HI — фон


def cutout(src) -> np.ndarray:
    """Возвращает картинку как массив RGBA (float, 0..255) без пурпурного фона."""
    rgb = np.asarray(Image.open(src).convert("RGB")).astype(np.float32)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]

    # У пурпурного R и B высокие, G нулевой. У цветов персонажа эта разница <= 0.
    magenta = np.minimum(r, b) - g
    alpha = 1.0 - np.clip((magenta - LO) / (HI - LO), 0.0, 1.0)

    # Убираем пурпурную кайму: пиксель = alpha*цвет + (1-alpha)*фон
    bg = np.array([255.0, 0.0, 255.0], dtype=np.float32)
    a = alpha[..., None]
    fg = np.where(a > 0.01, (rgb - (1.0 - a) * bg) / np.maximum(a, 0.01), 0.0)
    return np.dstack([np.clip(fg, 0.0, 255.0), alpha * 255.0])


def save(rgba: np.ndarray, dst) -> None:
    rgba = rgba.round()
    rgba[rgba[..., 3] == 0] = 0   # под прозрачными пикселями цвет не нужен — файл выходит меньше
    Image.fromarray(rgba.round().astype(np.uint8), "RGBA").save(dst)


def remove_magenta(src, dst) -> None:
    save(cutout(src), dst)
    print(f"{dst}: готово")


if __name__ == "__main__":
    remove_magenta(sys.argv[1], sys.argv[2])
