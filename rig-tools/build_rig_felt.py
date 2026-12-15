"""Собирает слои рига «ёлочная игрушка из фетра» из одного листа Gemini (сетка 4x2).

Ячейки листа: 1 — обычный, 2 — моргание, 3 — рот полуоткрыт, 4 — рот открыт,
5 — взгляд влево. Ячейки 6-8 (лысый и волосы отдельно) не используются:
игрушка качается целиком на петельке, волосы у неё пришиты.

Слои кладутся в layers_felt, увеличенные вдвое.

Запуск:  python build_rig_felt.py
"""
import json
from pathlib import Path

import numpy as np
from PIL import Image

import cv2
from build_rig_psy import H, SCALE, W, align, big, changed, grow, key, layer, shrink, soft
from remove_bg import save

HERE = Path(__file__).parent.parent   # корень проекта
SHEET = HERE / "sources" / "Gemini_Generated_Image_nd5el9nd5el9nd5e.jpeg"
OUT = HERE / "layers_felt"
FACE_TOP, SPLIT, CHIN = 270, 405, 560   # лоб, граница глаза/рот (кончик носа), подбородок


def clean_edge(col, a):
    """Убирает розовую кайму: у ворсистого края фетра фон просвечивает сквозь волокна."""
    band = grow(a < 0.5, 5)
    spill = np.clip(np.minimum(col[..., 0], col[..., 2]) - col[..., 1], 0, None) * band
    col = col.copy()
    col[..., 0] -= spill
    col[..., 2] -= spill
    return col, np.minimum(a, cv2.GaussianBlur(shrink(a > 0.5, 1).astype(np.float32), (0, 0), 0.8))


def build():
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    sheet = np.asarray(Image.open(SHEET).convert("RGB")).astype(np.float32)
    raw = [sheet[r * H:(r + 1) * H, c * W:(c + 1) * W].copy() for r in range(2) for c in range(4)]
    c1 = raw[0]
    c2, c3, c4, c5 = (align(raw[i], c1, slice(520, 740), True) for i in (1, 2, 3, 4))
    base, col2, col3, col4, col5 = key(c1), key(c2)[0], key(c3)[0], key(c4)[0], key(c5)[0]

    col1, a1 = clean_edge(*base)

    rows = np.arange(H)[:, None] * np.ones((1, W))
    inside = shrink(a1 > 0.9, 6)
    # В кадрах меняются не только глаза и рот, но и брови со щеками — берём их в заплатки целиком.
    eyes = soft((changed(c2, c1) | changed(c5, c1)) & inside & (rows >= FACE_TOP) & (rows < SPLIT))
    mouth = soft((changed(c3, c1) | changed(c4, c1)) & inside & (rows >= SPLIT) & (rows < CHIN))

    save(big(layer(col1, a1)), OUT / "1_base.png")
    save(big(layer(col2, eyes)), OUT / "2_eyes_closed.png")
    save(big(layer(col5, eyes)), OUT / "2_eyes_left.png")
    # Говорящий рот — лента кадров: закрыт, полуоткрыт, открыт, полуоткрыт.
    ys, xs = np.where(mouth > 0)
    x0, x1, y0, y1 = xs.min() - 4, xs.max() + 5, ys.min() - 4, ys.max() + 5
    frames = [big(layer(c, mouth)[y0:y1, x0:x1]) for c in (col1, col3, col4, col3)]
    save(np.hstack(frames), OUT / "3_mouth_talk.png")
    offsets = {"3_mouth_talk": [((x0 + x1) / 2 - W / 2) * SCALE, ((y0 + y1) / 2 - H / 2) * SCALE]}
    (OUT / "offsets.json").write_text(json.dumps(offsets), encoding="utf-8")
    # Верх петельки — за него игрушка «висит» и качается.
    top = np.where(a1 > 0.5)
    y = top[0].min()
    print("loop top:", int(top[1][top[0] == y].mean()) * SCALE, int(y) * SCALE)
    for f in sorted(OUT.glob("*.png")):
        print(f.name, Image.open(f).size)


if __name__ == "__main__":
    build()
