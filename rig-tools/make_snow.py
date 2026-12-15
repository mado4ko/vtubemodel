"""Рисует зацикленный падающий снег для PNGTuber Plus.

Программа проигрывает спрайт как горизонтальную ленту кадров, поэтому снег —
это четыре ленты-колонки (каждая 512x2048, 16 кадров), стоящие бок о бок.
Одна лента на всю ширину вышла бы шире, чем видеокарта умеет грузить.

Цикл бесшовный: за 16 кадров каждая снежинка проходит ровно один шаг своей
вертикальной сетки и делает целое число покачиваний, так что кадр 16 = кадр 0.

Запуск:  python make_snow.py
"""
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).parent.parent / "layers"

COLUMNS = 4
W, H = 512, 2048          # размер одного кадра
FRAMES = 16
SS = 2                    # сглаживание: рисуем вдвое крупнее и уменьшаем

# вид снежинок: (шаг сетки по вертикали, сколько на шаг, радиус от-до, непрозрачность, покачивание)
LAYERS = [
    (256, 5, (3, 5), 170, 6),     # дальние: мелкие, медленные
    (512, 5, (7, 11), 235, 14),   # ближние: крупные, вдвое быстрее
]
EDGE = (176, 196, 226)    # голубоватая кромка, чтобы снег читался на светлом фоне
WHITE = (255, 255, 255)


def make_column(seed: int) -> Image.Image:
    rng = random.Random(seed)
    flakes = []
    for period, count, (r0, r1), alpha, sway in LAYERS:
        for _ in range(count):
            r = rng.uniform(r0, r1)
            flakes.append(dict(
                period=period, r=r, alpha=alpha, sway=sway,
                x=rng.uniform(sway + r + 4, W - sway - r - 4),   # не вылезаем за край колонки
                y=rng.uniform(0, period),
                phase=rng.uniform(0, math.tau),
                cycles=rng.choice([1, 2]),
            ))

    sheet = Image.new("RGBA", (W * FRAMES, H), (0, 0, 0, 0))
    for f in range(FRAMES):
        t = f / FRAMES
        frame = Image.new("RGBA", (W * SS, H * SS), (0, 0, 0, 0))
        draw = ImageDraw.Draw(frame)
        for fl in flakes:
            x = fl["x"] + fl["sway"] * math.sin(math.tau * fl["cycles"] * t + fl["phase"])
            y0 = (fl["y"] + fl["period"] * t) % fl["period"]
            for y in range(-fl["period"], H + fl["period"], fl["period"]):
                cx, cy, r = x * SS, (y + y0) * SS, fl["r"] * SS
                draw.ellipse([cx - r - 3, cy - r - 3, cx + r + 3, cy + r + 3], fill=EDGE + (fl["alpha"],))
                draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=WHITE + (fl["alpha"],))
        sheet.paste(frame.resize((W, H), Image.LANCZOS), (f * W, 0))
    return sheet


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    for i in range(COLUMNS):
        path = OUT / f"9_snow_{i + 1}.png"
        make_column(seed=100 + i).save(path)
        print(f"{path.name}: {path.stat().st_size / 1e3:.0f} КБ")
