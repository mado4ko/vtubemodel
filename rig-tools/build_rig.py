"""Собирает слои для PNGTuber Plus из картинок Gemini.

Детали (тело, лысая голова, волосы, усы) берутся как есть, только без фона.
Брови и нос переносятся на лысую голову с кадра «глаза закрыты, рот закрыт».
Глаза и рот вырезаются отдельными слоями в двух вариантах: открытые и закрытые.

Запуск:  python build_rig.py
"""
import json
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_fill_holes

from build_rig_psy import key
from remove_bg import cutout, save

HERE = Path(__file__).parent.parent   # корень проекта
OUT = HERE / "layers"
SRC = HERE / "sources"
G = "Gemini_Generated_Image_"

# Кадры целиком
F_OPEN = SRC / f"{G}odbxw9odbxw9odbx.jpeg"    # глаза открыты, рот закрыт
F_BLINK = SRC / f"{G}rpta03rpta03rpta.jpeg"   # глаза закрыты, рот закрыт
F_TALK = SRC / f"{G}dfy3vldfy3vldfy3.jpeg"    # глаза закрыты, рот открыт
F_LEFT = SRC / f"{G}98myj398myj398my.jpeg"    # взгляд влево, рот закрыт
F_HALF = SRC / f"{G}m5307sm5307sm530.jpeg"    # глаза закрыты, рот полуоткрыт
# Отдельные детали
P_BODY = SRC / f"{G}v5igf6v5igf6v5ig.jpeg"
P_HEAD = SRC / f"{G}v5igf6v5igf6v5ig(1).jpeg"
P_HAIR_FRONT = SRC / f"{G}v5igf6v5igf6v5ig(2).jpeg"
P_HAIR_BACK = SRC / f"{G}v5igf6v5igf6v5ig(3).jpeg"
P_MUSTACHE = SRC / f"{G}v5igf6v5igf6v5ig(4).jpeg"
# Вторая волна: новая чёлка и новогодний набор
P_HAIR_FRONT_NEW = SRC / f"{G}vxczrgvxczrgvxcz.jpeg"   # идёт в риг вместо старой чёлки
P_HAT = SRC / f"{G}c28b4dc28b4dc28b.jpeg"
P_PANIC = SRC / f"{G}ajysylajysylajys.jpeg"         # эмоция «паника» — целый кадр, на слои не режется
P_PROP = SRC / f"{G}t4w424t4w424t4w4.jpeg"          # лист 2x2: персонаж в шапочке (отсюда берём саму шапочку)
P_PROP_SPIN = SRC / f"{G}bbvd1vbbvd1vbbvd.jpeg"     # тот же лист с перерисованным пропеллером: 4 фазы оборота
P_BODY_XMAS = SRC / f"{G}a2miv1a2miv1a2mi.jpeg"   # тёмно-зелёная с котом (красная была ot5ocvot5ocvot5o)

DIFF = 30      # насколько пиксели должны отличаться, чтобы попасть в заплатку
FEATHER = 5    # мягкость края
BROW_BOX = (965, 555, 1295, 656)         # область правой брови (x0, y0, x1, y1)
BROW_OUTLINE = [(992, 606), (1060, 596), (1160, 589), (1208, 598), (1246, 618), (1266, 643),
                (1160, 626), (1060, 632), (994, 638)]  # контур правой брови по центру обводки
INK = (12, 8, 8)                         # цвет обводки
STROKE = 10                              # толщина обводки


def rgb(path: Path) -> np.ndarray:
    return np.asarray(Image.open(path).convert("RGB")).astype(np.float32)


def disk(px: int) -> np.ndarray:
    return cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * px + 1, 2 * px + 1))


def grow(mask: np.ndarray, px: int) -> np.ndarray:
    return cv2.dilate(mask.astype(np.uint8), disk(px)).astype(bool)


def shrink(mask: np.ndarray, px: int) -> np.ndarray:
    return cv2.erode(mask.astype(np.uint8), disk(px)).astype(bool)


def soft(mask: np.ndarray) -> np.ndarray:
    """Смягчает край маски внутрь, не вылезая за её границу."""
    core = shrink(mask, 2 * FEATHER).astype(np.float32)
    return cv2.GaussianBlur(core, (0, 0), FEATHER)


def drop_specks(mask: np.ndarray, min_area: int) -> np.ndarray:
    n, labels, stats, _ = cv2.connectedComponentsWithStats(mask.astype(np.uint8))
    keep = [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= min_area]
    return np.isin(labels, keep)


def draw_brow(shape, points, fill) -> np.ndarray:
    """Рисует бровь (заливка + обводка) со сглаживанием. Возвращает RGBA."""
    k = 4
    h, w = shape
    big = Image.new("RGBA", (w * k // 4, h * k // 4), (0, 0, 0, 0))  # рисуем только нужный кусок
    ox, oy = min(x for x, _ in points) - 40, min(y for _, y in points) - 40
    pts = [((x - ox) * k, (y - oy) * k) for x, y in points]
    d = ImageDraw.Draw(big)
    d.polygon(pts, fill=fill + (255,))
    d.line(pts + pts[:2], fill=INK + (255,), width=STROKE * k, joint="curve")
    small = big.resize((big.width // k, big.height // k), Image.LANCZOS)
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    out.paste(small, (ox, oy))
    return np.asarray(out).astype(np.float32)


def changed(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """Области, где кадры a и b заметно отличаются (без шума JPEG)."""
    d = (np.abs(a - b).max(axis=2) > DIFF).astype(np.uint8)
    d = cv2.morphologyEx(d, cv2.MORPH_OPEN, disk(2))
    d = cv2.morphologyEx(grow(d, 15).astype(np.uint8), cv2.MORPH_CLOSE, disk(30))
    return binary_fill_holes(d)


def below_mustache_middle(must_alpha: np.ndarray) -> np.ndarray:
    """Маска всего, что ниже средней линии усов (чтобы рот не вылезал над усами)."""
    h, w = must_alpha.shape
    cols = np.where(must_alpha.any(axis=0))[0]
    mid = np.zeros(w, dtype=np.float32)
    for x in cols:
        ys = np.where(must_alpha[:, x])[0]
        mid[x] = (ys[0] + ys[-1]) / 2
    mid[: cols[0]] = mid[cols[0]]
    mid[cols[-1] + 1 :] = mid[cols[-1]]
    return np.arange(h)[:, None] >= mid[None, :]


def with_alpha(color: np.ndarray, alpha01: np.ndarray) -> np.ndarray:
    return np.dstack([color, alpha01 * 255.0])


def fit(img: np.ndarray, ref: np.ndarray, top: int) -> np.ndarray:
    """Подгоняет кадр к образцу (сдвиг и лёгкий масштаб), сравнивая всё, что ниже строки top."""
    k = 4
    small = lambda a: cv2.resize(cv2.cvtColor(a.astype(np.uint8), cv2.COLOR_RGB2GRAY), None, fx=1 / k, fy=1 / k,
                                 interpolation=cv2.INTER_AREA).astype(np.float32)
    mask = np.zeros((ref.shape[0] // k, ref.shape[1] // k), np.uint8)
    mask[top // k:] = 255
    crit = (cv2.TERM_CRITERIA_EPS | cv2.TERM_CRITERIA_COUNT, 500, 1e-7)
    _, warp = cv2.findTransformECC(small(ref), small(img), np.eye(2, 3, dtype=np.float32), cv2.MOTION_AFFINE,
                                   crit, mask, 5)
    warp[:, 2] *= k
    out = cv2.warpAffine(img, warp, ref.shape[1::-1], flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP,
                         borderMode=cv2.BORDER_CONSTANT, borderValue=(255, 0, 255))
    return np.clip(out, 0, 255)


def hat_cells(path: Path, f_open: np.ndarray):
    """Режет лист 2x2 с персонажем в шапочке, подгоняет кадры к образцу и находит шапочку.
    Возвращает кадры, их (цвет, прозрачность шапочки) и маски шапочки."""
    sheet = rgb(path)
    h, w = sheet.shape[0] // 2, sheet.shape[1] // 2
    cells = [cv2.resize(sheet[r * h:(r + 1) * h, c * w:(c + 1) * w], f_open.shape[1::-1],
                        interpolation=cv2.INTER_CUBIC) for r in range(2) for c in range(2)]
    first = fit(cells[0], f_open, 600)                      # по лицу и телу: шапочки в образце нет
    cells = [first] + [fit(c, first, 240) for c in cells[1:]]   # остальные — по первому кадру вместе с шапочкой

    yy, xx = np.mgrid[0:f_open.shape[0], 0:f_open.shape[1]]
    keyed, masks = [], []
    for c in cells:
        col, a = key(c)
        r, g, b = c[..., 0], c[..., 1], c[..., 2]
        brown = (r > g) & (g > b) & (r < 150) & (r - b > 20)
        m = (np.abs(c - f_open).max(axis=2) > 45) & (a > 0.5) & (yy < 700)
        m &= ~((xx < 805) & ((yy > 235) | brown))            # вихор слева — это волосы, а не шапочка
        m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, disk(2))
        n, labels, stats, centers = cv2.connectedComponentsWithStats(m)
        m = np.isin(labels, [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] > 1500 and centers[i][1] < 480])
        dark = (c.max(axis=2) < 80) & (a > 0.5) & (xx >= 790) & (yy < 480)
        for _ in range(4):                                   # контур шапочки совпадает с контуром старых волос
            m |= grow(m, 3) & dark
        m = binary_fill_holes(cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_CLOSE, disk(5))) & (a > 0.05)
        spill = np.clip(np.minimum(col[..., 0], col[..., 2]) - col[..., 1], 0, None)   # розовый отсвет фона на контуре
        col[..., 0] -= spill
        col[..., 2] -= spill
        keyed.append((col, np.minimum(a, cv2.GaussianBlur(shrink(m, 1).astype(np.float32), (0, 0), 1.0))))
        masks.append(m)
    return cells, keyed, masks


def moving_zone(cells, masks) -> np.ndarray:
    """Пропеллер — то, что меняется от кадра к кадру (тонкие расхождения по швам шапочки не в счёт)."""
    moving = np.zeros(masks[0].shape, bool)
    for i in range(4):
        for j in range(i + 1, 4):
            moving |= (masks[i] != masks[j]) | ((np.abs(cells[i] - cells[j]).max(axis=2) > 45) & (masks[i] | masks[j]))
    moving = cv2.morphologyEx(moving.astype(np.uint8), cv2.MORPH_OPEN, disk(6))
    n, labels, stats, _ = cv2.connectedComponentsWithStats(moving)
    return grow(labels == 1 + np.argmax(stats[1:, cv2.CC_STAT_AREA]), 8)


def propeller_hat(f_open: np.ndarray):
    """Шапочка с пропеллером. Шапочка — с первого листа (он чётче), кадры пропеллера — со второго,
    где нарисованы настоящие фазы оборота. Возвращает слой шапочки, 4 кадра пропеллера (обрезанные)
    и смещение центра обрезки от центра холста."""
    old_cells, old_keyed, old_masks = hat_cells(P_PROP, f_open)
    cells, keyed, masks = hat_cells(P_PROP_SPIN, f_open)
    # Зона пропеллера — где он бывает на любом из листов: старый пропеллер с шапочки надо убрать целиком.
    prop = moving_zone(cells, masks) | moving_zone(old_cells, old_masks)
    prop_soft = np.maximum(prop, cv2.GaussianBlur(prop.astype(np.float32), (0, 0), 2.0))

    # В зоне пропеллера шапочку целиком рисуют кадры пропеллера, поэтому на слое шапочки там пусто.
    col, a = old_keyed[0]
    cap = with_alpha(col, a * ~prop)
    ys, xs = np.where(prop)
    x0, x1, y0, y1 = xs.min() - 8, xs.max() + 9, max(ys.min() - 8, 0), ys.max() + 9
    frames = [with_alpha(col, a * prop_soft)[y0:y1, x0:x1] for col, a in keyed]
    center = [(x0 + x1) / 2 - cap.shape[1] / 2, (y0 + y1) / 2 - cap.shape[0] / 2]
    return cap, frames, center


def build() -> None:
    OUT.mkdir(exist_ok=True)
    for old in OUT.glob("*.png"):
        if not old.name.startswith("9_snow"):   # снег рисует make_snow.py, его не трогаем
            old.unlink()

    body, head = cutout(P_BODY), cutout(P_HEAD)
    hair_front, hair_back, mustache = cutout(P_HAIR_FRONT), cutout(P_HAIR_BACK), cutout(P_MUSTACHE)
    f_open, f_blink, f_talk, f_left, f_half = rgb(F_OPEN), rgb(F_BLINK), rgb(F_TALK), rgb(F_LEFT), rgb(F_HALF)

    head_in = shrink(head[..., 3] > 230, 28)          # внутри контура головы
    hair = hair_front[..., 3] > 25
    must = mustache[..., 3] > 25

    # Лицо (брови, закрытые глаза, нос, закрытый рот) -> на лысую голову.
    # Вдали от волос переносим всё как есть. Рядом с волосами на коже лежит
    # тень от чёлки, поэтому там берём только тёмные линии (брови, контуры).
    skin = head[..., :3].copy()
    dark = f_blink.mean(axis=2) < 140
    face = soft(head_in & ~grow(hair, 45) & ~grow(must, 8))
    lines = drop_specks(dark & head_in & ~grow(hair, 6) & ~grow(must, 8), 300)
    face = np.maximum(face, cv2.GaussianBlur(grow(lines, 2).astype(np.float32), (0, 0), 1.5))[..., None]
    head[..., :3] = skin * (1 - face) + f_blink * face

    # Правую бровь в кадре наполовину закрывает чёлка: стираем обрывок и рисуем её заново.
    x0, y0, x1, y1 = BROW_BOX
    box = np.zeros(dark.shape, bool)
    box[y0:y1, x0:x1] = True
    erase = cv2.GaussianBlur((grow(dark, 4) & box).astype(np.float32), (0, 0), 1.5)[..., None]
    head[..., :3] = head[..., :3] * (1 - erase) + skin * erase
    brow = draw_brow(dark.shape, BROW_OUTLINE, tuple(int(v) for v in np.median(f_blink[606:622, 1040:1140].reshape(-1, 3), axis=0)))
    a = brow[..., 3:] / 255.0
    head[..., :3] = head[..., :3] * (1 - a) + brow[..., :3] * a

    # Глаза и рот — отдельными слоями в двух вариантах, а с головы их стираем.
    eyes = soft((changed(f_open, f_blink) | changed(f_left, f_blink)) & head_in & ~grow(hair, 8))
    mouth_area = (changed(f_talk, f_blink) | changed(f_half, f_blink)) & head_in & below_mustache_middle(must)
    mouth_open = soft(mouth_area)
    mouth_closed = soft(mouth_area & ~grow(must, 8))
    wipe = np.maximum(eyes, mouth_open)[..., None]
    head[..., :3] = head[..., :3] * (1 - wipe) + skin * wipe

    save(hair_back, OUT / "1_hair_back.png")
    save(body, OUT / "2_body.png")
    save(head, OUT / "3_head.png")
    save(with_alpha(f_blink, eyes), OUT / "4_eyes_closed.png")
    save(with_alpha(f_open, eyes), OUT / "4_eyes_open.png")
    save(with_alpha(f_left, eyes), OUT / "4_eyes_left.png")
    save(with_alpha(f_blink, mouth_closed), OUT / "5_mouth_closed.png")
    # Говорящий рот — лента кадров: закрыт, полуоткрыт, открыт, полуоткрыт.
    # Кадры обрезаны до области рта, а смещение от центра холста записано в offsets.json.
    ys, xs = np.where(mouth_open > 0)
    x0, x1, y0, y1 = xs.min() - 8, xs.max() + 9, ys.min() - 8, ys.max() + 9
    frames = [with_alpha(f, mouth_open)[y0:y1, x0:x1] for f in (f_blink, f_half, f_talk, f_half)]
    save(np.hstack(frames), OUT / "5_mouth_talk.png")
    offsets = {"5_mouth_talk": [(x0 + x1) / 2 - head.shape[1] / 2, (y0 + y1) / 2 - head.shape[0] / 2]}
    cap, spin, center = propeller_hat(f_open)
    save(cap, OUT / "8_prop_cap.png")
    save(spin[0], OUT / "8_prop_idle.png")
    save(np.hstack(spin), OUT / "8_prop_spin.png")
    offsets["8_prop_idle"] = offsets["8_prop_spin"] = center
    (OUT / "offsets.json").write_text(json.dumps(offsets), encoding="utf-8")
    save(mustache, OUT / "6_mustache.png")
    # Старая чёлка (hair_front) нужна только как маска для лица; в риг идёт новая.
    save(cutout(P_HAIR_FRONT_NEW), OUT / "7_hair_front.png")
    save(cutout(P_BODY_XMAS), OUT / "2_body_xmas.png")
    save(cutout(P_HAT), OUT / "8_hat.png")
    save(cutout(P_PANIC), OUT / "p_panic.png")
    for f in sorted(OUT.glob("*.png")):
        print(f.name)


if __name__ == "__main__":
    build()
