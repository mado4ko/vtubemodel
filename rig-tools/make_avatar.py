r"""Собирает готовый файл аватара PNGTuber Plus (MEDOVUJ_rig_vN.save) из папки layers.

В файле уже выставлены привязки, порядок слоёв, показ по речи и морганию
и стартовые настройки движения.

Программа открывает только файлы *.save из своей папки данных, поэтому
готовый файл нужно скопировать в
%APPDATA%\Godot\app_userdata\PNGTuberPlus и загрузить кнопкой Load.

Каждый запуск создаёт файл со следующим номером версии (v4, v5, ...),
старые версии не трогает. Самая свежая — с наибольшим номером.

Запуск:  python make_avatar.py
"""
import base64
import json
import os
import re
from pathlib import Path

HERE = Path(__file__).parent.parent   # корень проекта
LAYERS = HERE / "layers"
RIGS = HERE / "rigs"   # сюда пишутся готовые MEDOVUJ_rig_vN.save
NAME = "MEDOVUJ_rig_v{}.save"
APP_DIR = Path(os.environ.get("APPDATA", "")) / "Godot" / "app_userdata" / "PNGTuberPlus"
APP_PATH = "user://layers/"   # откуда программа берёт картинки; если их там нет — из самого файла

CANVAS = 2048
# Точки вращения в координатах картинки (пиксели от левого верхнего угла)
NECK = (1000, 1150)       # голова качается вокруг шеи
CROWN = (1000, 330)       # волосы качаются вокруг макушки

ALWAYS, NOT_TALKING, TALKING = 0, 1, 2      # показ по речи
EYES_OPEN, EYES_CLOSED = 1, 2               # показ по морганию (0 = всегда)

def vec(x: float, y: float) -> str:
    return f"Vector2({int(x)}, {int(y)})"


# Костюмы (слоты 1..10). Слой, которого здесь нет, виден везде, кроме целых кадров-эмоций.
#   1 — обычный            2 — взгляд влево
#   3 — новогодний со снегом    4 — то же, взгляд влево
#   5 — новогодний без снега    6 — то же, взгляд влево
#   7 — паника: весь обычный персонаж спрятан, вместо него один целый кадр
#   8 — шапочка с пропеллером   9 — то же, взгляд влево
LOOK_LEFT = {2, 4, 6, 9}
XMAS = {3, 4, 5, 6}
SNOW = {3, 4}
PANIC = {7}
PROP = {8, 9}
ALL = set(range(1, 11))
DEFAULT = ALL - PANIC          # где виден слой, которого нет в COSTUMES
COSTUMES = {
    "p_panic": PANIC,
    "4_eyes_open": DEFAULT - LOOK_LEFT,
    "4_eyes_left": LOOK_LEFT,
    "2_body_xmas": XMAS,
    "8_hat": XMAS,
    "8_prop_cap": PROP, "8_prop_idle": PROP, "8_prop_spin": PROP,
    **{f"9_snow_{i}": SNOW for i in range(1, 5)},
}

# имя, родитель, глубина, точка вращения, остальные настройки
SPRITES = [
    ("2_body", None, -1, None, dict(xAmp=4, xFrq=0.002, yAmp=10, yFrq=0.004)),
    ("2_body_xmas", "2_body", -1, None, {}),   # ложится поверх обычной футболки
    ("3_head", "2_body", 0, NECK, dict(drag=2)),
    ("1_hair_back", "3_head", -2, CROWN, dict(drag=3, rotDrag=-1, rLimitMin=-5, rLimitMax=5)),
    ("4_eyes_closed", "3_head", 1, None, dict(showBlink=EYES_CLOSED)),
    ("4_eyes_open", "3_head", 1, None, dict(showBlink=EYES_OPEN)),
    ("4_eyes_left", "3_head", 1, None, dict(showBlink=EYES_OPEN)),
    ("5_mouth_closed", "3_head", 1, None, dict(showTalk=NOT_TALKING)),
    # Говорящий рот: лента из 4 кадров; скорость 48 = около 8,5 кадра в секунду.
    ("5_mouth_talk", "3_head", 1, None, dict(showTalk=TALKING, frames=4, animSpeed=48)),
    ("6_mustache", "3_head", 2, None, dict(drag=2)),
    ("7_hair_front", "3_head", 3, CROWN, dict(drag=2, rotDrag=1, rLimitMin=-4, rLimitMax=4)),
    ("8_hat", "3_head", 4, CROWN, dict(drag=2, rotDrag=1, rLimitMin=-4, rLimitMax=4)),  # как чёлка, чтобы не съезжала
    # Шапочка с пропеллером: пропеллер стоит, пока молчишь, и крутится (лента из 4 кадров), пока говоришь.
    # Все три слоя качаются одинаково, чтобы пропеллер не отрывался от шапочки.
    ("8_prop_cap", "3_head", 4, CROWN, dict(drag=2, rotDrag=1, rLimitMin=-4, rLimitMax=4)),
    ("8_prop_idle", "3_head", 5, CROWN, dict(drag=2, rotDrag=1, rLimitMin=-4, rLimitMax=4, showTalk=NOT_TALKING)),
    ("8_prop_spin", "3_head", 5, CROWN, dict(drag=2, rotDrag=1, rLimitMin=-4, rLimitMax=4, showTalk=TALKING,
                                             frames=4, animSpeed=60)),
    # Эмоции целым кадром: отдельный корневой слой, дышит как тело.
    ("p_panic", None, 0, None, dict(xAmp=4, xFrq=0.002, yAmp=10, yFrq=0.004)),
    # Снег: четыре колонки по 512 px бок о бок, каждая — лента из 16 кадров (см. make_snow.py).
    # Скорость 60 = 10 кадров в секунду при лимите 60 FPS.
    *[(f"9_snow_{i + 1}", None, 6, None, dict(frames=16, animSpeed=60, pos=vec(-768 + 512 * i, 0)))
      for i in range(4)],
]


def next_version() -> int:
    """Следующий свободный номер: смотрим и эту папку, и папку программы."""
    pattern = re.compile(NAME.format(r"(\d+)").replace(".", r"\."))
    found = [int(m.group(1)) for d in (RIGS, APP_DIR) if d.is_dir()
             for f in d.iterdir() if (m := pattern.fullmatch(f.name))]
    return max(found, default=0) + 1


def costume_layers(name: str, costumes=None, default=None) -> str:
    shown = (COSTUMES if costumes is None else costumes).get(name, DEFAULT if default is None else default)
    return "[" + ", ".join(str(int(i in shown)) for i in range(1, 11)) + "]"


def build(sprites=None, costumes=None, default=None, layers=LAYERS, app_path=APP_PATH,
          canvas=(CANVAS, CANVAS)) -> dict:
    """Без аргументов собирает основной риг; другие риги передают свой набор слоёв."""
    SPRITES_ = SPRITES if sprites is None else sprites
    # Обрезанные слои: насколько их центр смещён от центра холста (пишет build_rig.py)
    offsets = json.loads((layers / "offsets.json").read_text(encoding="utf-8"))
    ids = {name: 100000 + i for i, (name, *_) in enumerate(SPRITES_)}
    pivots = {}   # точка вращения каждого спрайта относительно центра картинки
    data = {}
    for i, (name, parent, z, pivot, extra) in enumerate(SPRITES_):
        px, py = (pivot[0] - canvas[0] / 2, pivot[1] - canvas[1] / 2) if pivot else (0, 0)
        pivots[name] = (px, py)
        ppx, ppy = pivots[parent] if parent else (0, 0)
        dx, dy = offsets.get(name, (0, 0))
        png = layers / f"{name}.png"
        sprite = {
            "type": "sprite",
            "path": app_path + png.name,
            "imageData": base64.b64encode(png.read_bytes()).decode("ascii"),
            "identification": ids[name],
            "parentId": ids[parent] if parent else None,
            # позиция — относительно точки вращения родителя; offset возвращает картинку на место.
            # У обрезанного слоя со своей точкой вращения сдвиг уходит в offset, чтобы точка осталась на месте.
            "pos": vec(px - ppx, py - ppy) if pivot else vec(px - ppx + dx, py - ppy + dy),
            "offset": vec(-px + dx, -py + dy) if pivot else vec(-px, -py),
            "zindex": z,
            "drag": 0, "xFrq": 0, "xAmp": 0, "yFrq": 0, "yAmp": 0, "rotDrag": 0,
            "showTalk": ALWAYS, "showBlink": ALWAYS,
            "rLimitMin": -180, "rLimitMax": 180,
            "costumeLayers": costume_layers(name, costumes, default),
            "stretchAmount": 0.0, "ignoreBounce": False,
            "frames": 1, "animSpeed": 0, "clipped": False, "toggle": "null",
        }
        sprite.update(extra)
        data[str(i)] = sprite
    return data


if __name__ == "__main__":
    out = RIGS / NAME.format(next_version())
    out.write_text(json.dumps(build()) + "\n", encoding="utf-8")
    print(f"{out.name}: {out.stat().st_size / 1e6:.1f} MB")
    print(f"Скопируй его в {APP_DIR}")
