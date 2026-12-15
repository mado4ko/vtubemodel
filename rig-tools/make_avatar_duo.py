r"""Собирает общий риг (следующий MEDOVUJ_rig_vN.save): ножки слева, обычный персонаж справа.

Персонаж — основной риг в обычной футболке (слои из layers), без новогоднего набора,
снега и паники. Ножки — из layers_feet. Костюмы: 1 — взгляд прямо, 2 — взгляд влево.

Запуск:  python make_avatar_duo.py
"""
import json
import re

import make_avatar as main
import make_avatar_feet as feet

SKIP = ("2_body_xmas", "8_hat", "p_panic", "9_snow")     # чего из основного рига не берём
LOOK_LEFT = {2}
COSTUMES = {"4_eyes_open": main.ALL - LOOK_LEFT, "4_eyes_left": LOOK_LEFT}
# Сдвиг каждой половины от центра сцены: между ними зазор 60 px, низ выровнен.
CHARACTER_AT = (720, 0)
FEET_AT = (-859, 256)


def shifted(data: dict, at, id_shift: int) -> list:
    """Сдвигает корневые слои на at и разводит номера слоёв, чтобы половины не пересекались."""
    out = []
    for sprite in data.values():
        sprite["identification"] += id_shift
        if sprite["parentId"] is None:
            x, y = (int(v) for v in re.findall(r"-?\d+", sprite["pos"].replace("Vector2", "")))
            sprite["pos"] = main.vec(x + at[0], y + at[1])
        else:
            sprite["parentId"] += id_shift
        out.append(sprite)
    return out


def build() -> dict:
    character = [s for s in main.SPRITES if not s[0].startswith(SKIP)]
    parts = shifted(main.build(character, COSTUMES, main.ALL), CHARACTER_AT, 0)
    parts += shifted(main.build(feet.SPRITES, {}, main.ALL, feet.LAYERS, "user://layers_feet/", feet.CANVAS),
                     FEET_AT, 1000)
    return {str(i): sprite for i, sprite in enumerate(parts)}


if __name__ == "__main__":
    out = main.RIGS / main.NAME.format(main.next_version())
    out.write_text(json.dumps(build()) + "\n", encoding="utf-8")
    print(f"{out.name}: {out.stat().st_size / 1e6:.1f} MB")
    print(f"Скопируй его в {main.APP_DIR}")
