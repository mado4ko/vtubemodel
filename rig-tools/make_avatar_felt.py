r"""Собирает файл аватара «ёлочная игрушка из фетра» (следующий MEDOVUJ_rig_vN.save) из папки layers_felt.

Слои делает build_rig_felt.py. Костюмы: 1 — взгляд прямо, 2 — взгляд влево.

Запуск:  python make_avatar_felt.py
"""
import json

from make_avatar import ALL, APP_DIR, EYES_CLOSED, EYES_OPEN, HERE, NAME, RIGS, TALKING, build, next_version

LAYERS = HERE / "layers_felt"
CANVAS = (1360, 1530)
LOOP_TOP = (680, 64)      # верх петельки: за эту точку игрушка «висит»
LOOK_LEFT = {2}
COSTUMES = {"2_eyes_left": LOOK_LEFT}

# имя, родитель, глубина, точка вращения, остальные настройки
SPRITES = [
    # Игрушка качается на петельке как маятник: программа наклоняет слой по скорости
    # его движения вверх-вниз, поэтому лёгкое покачивание (yAmp) даёт мерное раскачивание,
    # а подпрыгивание при речи — рывок до упора (rLimit).
    ("1_base", None, 0, LOOP_TOP, dict(yAmp=6, yFrq=0.03, rotDrag=20, rLimitMin=-6, rLimitMax=6)),
    # Открытые глаза и закрытый рот нарисованы на основе; заплатки ложатся поверх.
    ("2_eyes_left", "1_base", 1, None, dict(showBlink=EYES_OPEN)),
    ("2_eyes_closed", "1_base", 2, None, dict(showBlink=EYES_CLOSED)),
    # Лента из 4 кадров; скорость 48 = около 8,5 кадра в секунду.
    ("3_mouth_talk", "1_base", 2, None, dict(showTalk=TALKING, frames=4, animSpeed=48)),
]

if __name__ == "__main__":
    data = build(SPRITES, COSTUMES, ALL, LAYERS, "user://layers_felt/", CANVAS)
    out = RIGS / NAME.format(next_version())
    out.write_text(json.dumps(data) + "\n", encoding="utf-8")
    print(f"{out.name}: {out.stat().st_size / 1e6:.1f} MB")
    print(f"Скопируй его в {APP_DIR}")
