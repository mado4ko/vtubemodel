"""Собирает слои «кислотного» рига из одного листа Gemini (сетка 4x2).

Ячейки листа: 1 — обычный, 2 — моргание, 3 — рот полуоткрыт, 4 — рот открыт,
5 — взгляд влево, 6 — лысый, 7 — только «крышка» из волос, 8 — боковые волосы.

Слои кладутся в layers_psy, увеличенные вдвое (лист мелкий: 680x765 на кадр).

Запуск:  python build_rig_psy.py
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import binary_fill_holes

from remove_bg import save

HERE = Path(__file__).parent.parent   # корень проекта
SHEET = HERE / "sources" / "Gemini_Generated_Image_s3oh84s3oh84s3oh.jpeg"
OUT = HERE / "layers_psy"
W, H = 680, 765        # размер одной ячейки
SCALE = 2              # во сколько раз увеличиваем слои
LID_BOTTOM = 250       # выше этой строки — парящая «крышка», ниже — голова
MOUTH_TOP = 485        # граница между глазами и ртом (кончик носа)
FEATHER = 2


def disk(px):
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))


def grow(mask, px):
    return cv2.dilate(mask.astype(np.uint8), disk(px)).astype(bool)


def shrink(mask, px):
    return cv2.erode(mask.astype(np.uint8), disk(px)).astype(bool)


def soft(mask):
    """Смягчает край маски внутрь."""
    return cv2.GaussianBlur(shrink(mask, FEATHER).astype(np.float32), (0, 0), FEATHER)


def gray(a):
    return cv2.cvtColor(a.astype(np.uint8), cv2.COLOR_RGB2GRAY).astype(np.float32)


def keep_big(mask, min_area):
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    return np.isin(labels, [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= min_area])


def key(rgb):
    """Прозрачность по пурпурному фону. В самом персонаже много розового и
    фиолетового, поэтому фоном считается только пурпурный, соединённый с краем кадра."""
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    m = np.minimum(r, b) - g
    solid = (m > 150).astype(np.uint8)
    n, labels, stats, _ = cv2.connectedComponentsWithStats(solid)
    edge = np.unique(np.concatenate([labels[0], labels[-1], labels[:, 0], labels[:, -1]]))
    bg = np.isin(labels, edge[edge > 0])
    # Просветы фона внутри волос с краем не соединены: узнаём их по чистому пурпурному цвету.
    pure = np.abs(rgb - np.float32([255, 0, 255])).max(axis=2) < 45
    for i in range(1, n):
        if stats[i, cv2.CC_STAT_AREA] >= 12 and pure[labels == i].mean() > 0.6:
            bg |= labels == i
    near = grow(bg, 3)
    alpha = np.where(near, 1.0 - np.clip((m - 20.0) / 215.0, 0.0, 1.0), 1.0).astype(np.float32)
    a = alpha[..., None]
    fg = np.where(a > 0.01, (rgb - (1.0 - a) * np.float32([255, 0, 255])) / np.maximum(a, 0.01), 0.0)
    return np.clip(fg, 0, 255).astype(np.float32), alpha


def align(cell, ref, rows, affine):
    """Подгоняет ячейку к первой: сдвигом, а для нижнего ряда — ещё и лёгким масштабом."""
    mode = cv2.MOTION_AFFINE if affine else cv2.MOTION_TRANSLATION
    warp = np.eye(2, 3, dtype=np.float32)
    mask = np.zeros((H, W), np.uint8)
    mask[rows] = 255
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 300, 1e-7)
    _, warp = cv2.findTransformECC(gray(ref), gray(cell), warp, mode, crit, mask, 5)
    return cv2.warpAffine(cell, warp, (W, H), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP,
                          borderMode=cv2.BORDER_REPLICATE)


def changed(a, b, thr=40):
    d = (np.abs(a - b).max(axis=2) > thr).astype(np.uint8)
    d = cv2.morphologyEx(d, cv2.MORPH_OPEN, disk(1))
    d = cv2.morphologyEx(grow(d, 6).astype(np.uint8), cv2.MORPH_CLOSE, disk(12))
    return binary_fill_holes(d)


def big(rgba):
    """Увеличивает слой в SCALE раз без тёмной каймы по краю."""
    a = rgba[..., 3:] / 255.0
    pre = np.dstack([rgba[..., :3] * a, rgba[..., 3]])
    pre = cv2.resize(pre, None, fx=SCALE, fy=SCALE, interpolation=cv2.INTER_LANCZOS4)
    a = np.clip(pre[..., 3:], 0, 255) / 255.0
    return np.dstack([np.clip(np.where(a > 0.004, pre[..., :3] / np.maximum(a, 0.004), 0), 0, 255), a * 255.0])


def layer(color, alpha):
    return np.dstack([color, alpha * 255.0])


def build():
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.png"):
        old.unlink()
    sheet = np.asarray(Image.open(SHEET).convert("RGB")).astype(np.float32)
    raw = [sheet[r * H:(r + 1) * H, c * W:(c + 1) * W].copy() for r in range(2) for c in range(4)]
    body_rows, head_rows = slice(560, H), slice(LID_BOTTOM + 10, H)
    c1 = raw[0]
    c2, c3, c4 = (align(raw[i], c1, body_rows, False) for i in (1, 2, 3))
    c5, c6 = (align(raw[i], c1, head_rows, True) for i in (4, 5))

    col1, a1 = key(c1)
    col2, a2 = key(c2)
    col6, a6 = key(c6)
    rows = np.arange(H)[:, None] * np.ones((1, W))
    below_lid = rows >= LID_BOTTOM
    inside = shrink(a1 > 0.9, 6)

    # Боковые волосы берём по ячейке 8, где они нарисованы отдельно (она стоит на 2 px выше).
    # Ободок вокруг «космоса» в неё не входит и остаётся на основе неподвижным.
    side = np.roll(key(raw[7])[1] > 0.5, 2, axis=0)
    hair = (a1 > 0.5) & below_lid & grow(side, 3)
    hair = keep_big(cv2.morphologyEx(hair.astype(np.uint8), cv2.MORPH_CLOSE, disk(3)).astype(bool), 2500)
    hair &= a1 > 0.02
    hair_a = np.minimum(cv2.GaussianBlur(hair.astype(np.float32), (0, 0), 1.0), a1)

    # Основа: кадр с закрытыми глазами и ртом; под волосами — лысая голова с ушами.
    under = cv2.GaussianBlur(grow(hair, 3).astype(np.float32), (0, 0), 1.5)
    base_col = col2 * (1 - under[..., None]) + col6 * under[..., None]
    base_a = (a2 * (1 - under) + a6 * under) * below_lid
    base_a *= keep_big(base_a > 0.1, 400)      # обрывки прядей, оставшиеся без корня

    eyes = soft((changed(c1, c2) | changed(c5, c2)) & inside & below_lid & (rows < MOUTH_TOP) & ~grow(hair, 2))
    mouth = soft((changed(c3, c1) | changed(c4, c1)) & inside & (rows >= MOUTH_TOP) & (rows < 620))
    col3, col4, col5 = key(c3)[0], key(c4)[0], key(c5)[0]

    save(big(layer(base_col, base_a)), OUT / "1_base.png")
    save(big(layer(col1, hair_a)), OUT / "2_hair.png")
    save(big(layer(col1, eyes)), OUT / "3_eyes_open.png")
    save(big(layer(col5, eyes)), OUT / "3_eyes_left.png")
    # Говорящий рот — лента кадров: закрыт, полуоткрыт, открыт, полуоткрыт.
    ys, xs = np.where(mouth > 0)
    x0, x1, y0, y1 = xs.min() - 4, xs.max() + 5, ys.min() - 4, ys.max() + 5
    frames = [big(layer(c, mouth)[y0:y1, x0:x1]) for c in (col1, col3, col4, col3)]
    save(np.hstack(frames), OUT / "4_mouth_talk.png")
    save(big(layer(col1, a1 * ~below_lid)), OUT / "5_lid.png")
    offsets = {"4_mouth_talk": [((x0 + x1) / 2 - W / 2) * SCALE, ((y0 + y1) / 2 - H / 2) * SCALE]}
    (OUT / "offsets.json").write_text(json.dumps(offsets), encoding="utf-8")
    for f in sorted(OUT.glob("*.png")):
        print(f.name, Image.open(f).size)


if __name__ == "__main__":
    build()
