r"""Собирает файл аватара «кислотного» рига (следующий MEDOVUJ_rig_vN.save) из папки layers_psy.

Слои делает build_rig_psy.py. Костюмы: 1 — взгляд прямо, 2 — взгляд влево.

Запуск:  python make_avatar_psy.py
"""
import json

from make_avatar import ALL, APP_DIR, EYES_OPEN, HERE, NAME, RIGS, TALKING, build, next_version

LAYERS = HERE / "layers_psy"
CANVAS = (1360, 1530)
CROWN = (666, 600)        # боковые волосы качаются вокруг макушки
LID = (660, 300)          # центр парящей «крышки»
LOOK_LEFT = {2}
COSTUMES = {"3_eyes_open": ALL - LOOK_LEFT, "3_eyes_left": LOOK_LEFT}

# имя, родитель, глубина, точка вращения, остальные настройки
SPRITES = [
    ("1_base", None, 0, None, dict(xAmp=3, xFrq=0.002, yAmp=8, yFrq=0.004)),
    ("2_hair", "1_base", 1, CROWN, dict(drag=2, rotDrag=1, rLimitMin=-3, rLimitMax=3)),
    ("3_eyes_open", "1_base", 2, None, dict(showBlink=EYES_OPEN)),    # закрытые глаза нарисованы на основе
    ("3_eyes_left", "1_base", 2, None, dict(showBlink=EYES_OPEN)),
    # Лента из 4 кадров поверх закрытого рта основы; скорость 48 = около 8,5 кадра в секунду.
    ("4_mouth_talk", "1_base", 2, None, dict(showTalk=TALKING, frames=4, animSpeed=48)),
    # «Крышка» парит сама по себе: свой ритм покачивания и запаздывание при движении.
    ("5_lid", "1_base", 3, LID, dict(xAmp=4, xFrq=0.003, yAmp=14, yFrq=0.006,
                                     drag=4, rotDrag=1, rLimitMin=-6, rLimitMax=6)),
]

if __name__ == "__main__":
    data = build(SPRITES, COSTUMES, ALL, LAYERS, "user://layers_psy/", CANVAS)
    out = RIGS / NAME.format(next_version())
    out.write_text(json.dumps(data) + "\n", encoding="utf-8")
    print(f"{out.name}: {out.stat().st_size / 1e6:.1f} MB")
    print(f"Скопируй его в {APP_DIR}")
