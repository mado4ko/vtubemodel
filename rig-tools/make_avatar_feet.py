r"""Собирает файл аватара «ножки в сетке» (следующий MEDOVUJ_rig_vN.save) из папки layers_feet.

Слои делает build_rig_feet.py. Молчишь — ноги вместе; говоришь — раздвигаются и сдвигаются по кругу.

Запуск:  python make_avatar_feet.py
"""
import json

from make_avatar import ALL, APP_DIR, HERE, NAME, RIGS, NOT_TALKING, TALKING, build, next_version

LAYERS = HERE / "layers_feet"
CANVAS = (1536, 1536)

# имя, родитель, глубина, точка вращения, остальные настройки
SPRITES = [
    ("1_idle", None, 0, None, dict(showTalk=NOT_TALKING)),
    # Лента из 6 кадров; скорость 36 = 6 кадров в секунду, полный цикл за секунду.
    ("2_talk", None, 0, None, dict(showTalk=TALKING, frames=6, animSpeed=36)),
]

if __name__ == "__main__":
    data = build(SPRITES, {}, ALL, LAYERS, "user://layers_feet/", CANVAS)
    out = RIGS / NAME.format(next_version())
    out.write_text(json.dumps(data) + "\n", encoding="utf-8")
    print(f"{out.name}: {out.stat().st_size / 1e6:.1f} MB")
    print(f"Скопируй его в {APP_DIR}")
