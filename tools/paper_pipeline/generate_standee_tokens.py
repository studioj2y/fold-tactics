"""Tactile cardstock helpers, Phase-1 fallback unit standees, desk props & G1 contact sheets.

Uses Python 3.10 standard library + Pillow (PIL), with numpy available when needed.
"""

from __future__ import annotations

import math
import random
from pathlib import Path
from typing import Iterable

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

INK_RGB = (58, 42, 30)       # #3A2A1E
CREAM_RGB = (244, 235, 221)  # #F4EBDD
IVORY_RGB = (251, 247, 240)  # #FBF7F0
KRAFT_RGB = (201, 168, 124)  # #C9A87C
KRAFT_DEEP_RGB = (169, 132, 90)  # #A9845A

FACTION_RAMPS: dict[str, tuple[tuple[int, int, int], tuple[int, int, int], tuple[int, int, int]]] = {
    "crimson": ((155, 59, 55), (200, 86, 82), (224, 126, 120)),
    "azure": ((59, 95, 126), (88, 130, 166), (134, 172, 201)),
    "amber": ((173, 124, 34), (217, 164, 65), (236, 196, 107)),
    "verdant": ((50, 93, 60), (76, 130, 88), (120, 173, 130)),
    "soot": ((84, 68, 106), (122, 104, 146), (162, 145, 184)),
    "neutral": ((138, 124, 108), (176, 160, 140), (208, 196, 180)),
}

_GRAIN_TILE_CACHE: dict[tuple[int, int], Image.Image] = {}


def _build_cotton_grain_map(width: int, height: int) -> Image.Image:
    key = (width, height)
    cached = _GRAIN_TILE_CACHE.get(key)
    if cached is not None:
        return cached

    tw, th = 128, 128
    rng = random.Random(39)
    buf = bytearray(tw * th)
    for y in range(th):
        laid = math.sin(y * 1.25) * 4.5
        for x in range(tw):
            fleck = rng.gauss(0.0, 5.2)
            weave = math.sin((x + y * 0.45) * 0.85) * 2.2
            val = int(max(96, min(160, round(128.0 + laid + weave + fleck))))
            buf[y * tw + x] = val
    tile = Image.frombytes("L", (tw, th), bytes(buf))
    # Horizontal fiber continuity
    tile = tile.filter(ImageFilter.BoxBlur(0.5))

    tiled = Image.new("L", (width, height), 128)
    for py in range(0, height, th):
        for px in range(0, width, tw):
            tiled.paste(tile, (px, py))
    _GRAIN_TILE_CACHE[key] = tiled
    return tiled


def apply_cotton_grain_and_diecut(rgba: Image.Image, rim_px: int = 3) -> Image.Image:
    """Apply cold-press cotton grain, upper-left 3200K directional seam lighting & #FBF7F0 die-cut rim.

    Always call AFTER any horizontal mirroring so upper-left lighting stays physically consistent.
    """
    src = rgba.convert("RGBA")
    w, h = src.size
    a = src.getchannel("A")

    # 1. Cotton grain modulation (soft light approximation around 128 midpoint)
    grain = _build_cotton_grain_map(w, h)
    src_bytes = bytearray(src.tobytes())
    grain_bytes = grain.tobytes()

    # 2. Directional 3200K studio highlight (upper-left interior) & warm ink seam shade (lower-right interior)
    alpha_ul = ImageChops.offset(a, 2, 2).tobytes()
    alpha_br = ImageChops.offset(a, -2, -2).tobytes()
    a_bytes = a.tobytes()

    # Edge masks using interior erosion comparison + directional offsets
    for idx in range(w * h):
        av = a_bytes[idx]
        if av < 20:
            continue
        p = idx * 4
        gv = (grain_bytes[idx] - 128) * 0.45
        rr = src_bytes[p] + gv * 1.02
        gg = src_bytes[p + 1] + gv * 0.99
        bb = src_bytes[p + 2] + gv * 0.92

        # Pixels exposed on upper-left boundary (neighbor top-left is outside or transparent)
        ul_diff = max(0, av - alpha_ul[idx]) / 255.0
        # Pixels exposed on lower-right boundary
        br_diff = max(0, av - alpha_br[idx]) / 255.0

        if ul_diff > 0.05:
            k_lt = min(0.32, ul_diff * 0.28)
            rr = rr * (1.0 - k_lt) + IVORY_RGB[0] * k_lt
            gg = gg * (1.0 - k_lt) + IVORY_RGB[1] * k_lt
            bb = bb * (1.0 - k_lt) + IVORY_RGB[2] * k_lt
        if br_diff > 0.05:
            k_sh = min(0.34, br_diff * 0.30)
            rr = rr * (1.0 - k_sh) + INK_RGB[0] * k_sh
            gg = gg * (1.0 - k_sh) + INK_RGB[1] * k_sh
            bb = bb * (1.0 - k_sh) + INK_RGB[2] * k_sh

        src_bytes[p] = int(max(24, min(249, rr)))
        src_bytes[p + 1] = int(max(20, min(247, gg)))
        src_bytes[p + 2] = int(max(18, min(244, bb)))

    lit_fg = Image.frombytes("RGBA", (w, h), bytes(src_bytes))

    # 3. 3px #FBF7F0 die-cut cardstock rim + subtle outer #3A2A1E hairline
    if rim_px <= 0:
        return lit_fg

    k_size = rim_px * 2 + 1
    rim_mask = a.filter(ImageFilter.MaxFilter(k_size)).filter(ImageFilter.GaussianBlur(0.55))
    outer_mask = a.filter(ImageFilter.MaxFilter(k_size + 2))
    hairline_mask = ImageChops.subtract(outer_mask, rim_mask)

    rim_layer = Image.new("RGBA", (w, h), (*IVORY_RGB, 255))
    rim_layer.putalpha(rim_mask)

    hair_alpha = hairline_mask.point(lambda p: int(p * 0.45))
    hair_layer = Image.new("RGBA", (w, h), (*INK_RGB, 255))
    hair_layer.putalpha(hair_alpha)

    out = Image.alpha_composite(hair_layer, rim_layer)
    out = Image.alpha_composite(out, lit_fg)
    return out


def encode_alpha_mask64(rgba: Image.Image, threshold: int = 77) -> str:
    """Downsample alpha channel to 64x64 and encode 4096 bits as 1024 lowercase hex chars."""
    alpha64 = rgba.getchannel("A").resize((64, 64), Image.Resampling.BILINEAR)
    px = alpha64.tobytes()
    bits = []
    for v in px:
        bits.append(1 if v >= threshold else 0)
    hex_chars: list[str] = []
    for i in range(0, 4096, 4):
        nibble = (bits[i] << 3) | (bits[i + 1] << 2) | (bits[i + 2] << 1) | bits[i + 3]
        hex_chars.append(format(nibble, "x"))
    return "".join(hex_chars)


def _draw_diecut_frontline_unit(unit_type: str, faction: str) -> Image.Image:
    """Folded-cardstock die-cut silhouettes (no outer square backing card) for the 6 core units."""
    w, h = 256, 256
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    dark, base, light = FACTION_RAMPS[faction]
    f_dark = (*dark, 255)
    f_base = (*base, 255)
    f_light = (*light, 255)
    ink = (*INK_RGB, 255)
    cream = (*CREAM_RGB, 255)
    ivory = (*IVORY_RGB, 255)
    kraft = (*KRAFT_RGB, 255)
    kraft_d = (*KRAFT_DEEP_RGB, 255)

    if unit_type == "INF":
        # Folded small oval kraft foot disc + chibi cardstock rifleman facing RIGHT
        draw.ellipse([80, 198, 176, 224], fill=kraft, outline=ink, width=3)
        draw.line([86, 210, 170, 210], fill=kraft_d, width=2)
        # Kraft backpack roll & radio antenna
        draw.rounded_rectangle([78, 118, 108, 168], radius=6, fill=kraft_d, outline=ink, width=3)
        draw.line([88, 118, 82, 54], fill=ink, width=3)
        draw.ellipse([78, 48, 88, 58], fill=ivory, outline=ink, width=2)
        # Chunky folded torso coat & boots
        draw.rounded_rectangle([96, 170, 122, 210], radius=5, fill=ink)
        draw.rounded_rectangle([130, 170, 158, 210], radius=5, fill=ink)
        draw.rounded_rectangle([94, 114, 160, 178], radius=12, fill=f_base, outline=ink, width=3)
        draw.polygon([(98, 118), (156, 118), (150, 134), (102, 134)], fill=f_light)
        # Oversized chibi rounded Stahlhelm helmet + cream visor band
        draw.chord([84, 52, 174, 132], 180, 360, fill=f_base, outline=ink, width=3)
        draw.polygon([(82, 92), (176, 92), (172, 110), (88, 110)], fill=f_dark, outline=ink, width=3)
        draw.rectangle([108, 96, 158, 118], fill=cream, outline=ink, width=3)
        draw.ellipse([142, 102, 148, 110], fill=ink)
        # Heavy cardstock rifle + cream bayonet facing RIGHT
        draw.rounded_rectangle([114, 138, 196, 154], radius=4, fill=kraft, outline=ink, width=3)
        draw.rectangle([188, 134, 216, 142], fill=ivory, outline=ink, width=2)
        draw.polygon([(216, 134), (232, 138), (216, 142)], fill=ivory, outline=ink, width=2)
        return canvas

    if unit_type == "EXO":
        # Heavy folded-paper power armor exosuit on kraft base tab
        draw.rounded_rectangle([54, 198, 202, 226], radius=9, fill=kraft, outline=ink, width=3)
        # Big stompy boots
        draw.rounded_rectangle([72, 162, 118, 208], radius=8, fill=f_dark, outline=ink, width=3)
        draw.rounded_rectangle([138, 162, 184, 208], radius=8, fill=f_dark, outline=ink, width=3)
        # Broad shoulder pauldrons & twin shoulder missile pods
        draw.rounded_rectangle([62, 82, 110, 138], radius=10, fill=f_base, outline=ink, width=3)
        draw.rounded_rectangle([146, 82, 194, 138], radius=10, fill=f_base, outline=ink, width=3)
        draw.rounded_rectangle([76, 60, 108, 86], radius=4, fill=kraft, outline=ink, width=3)
        draw.rounded_rectangle([148, 60, 180, 86], radius=4, fill=kraft, outline=ink, width=3)
        # Cream armored cuirass + slit visor helmet
        draw.rounded_rectangle([88, 92, 168, 168], radius=12, fill=f_light, outline=ink, width=3)
        draw.rounded_rectangle([102, 108, 154, 150], radius=6, fill=cream, outline=ink, width=2)
        draw.rounded_rectangle([104, 64, 152, 100], radius=9, fill=f_base, outline=ink, width=3)
        draw.rectangle([120, 78, 150, 88], fill=ivory, outline=ink, width=2)
        # Twin anti-armor arm cannon facing RIGHT
        draw.rounded_rectangle([156, 116, 220, 136], radius=4, fill=kraft_d, outline=ink, width=3)
        draw.rectangle([196, 118, 224, 125], fill=ivory, outline=ink, width=2)
        draw.rectangle([196, 127, 224, 134], fill=ivory, outline=ink, width=2)
        return canvas

    if unit_type == "SCT":
        # Agile 4-wheel scout buggy facing RIGHT
        draw.rounded_rectangle([40, 198, 216, 226], radius=9, fill=kraft, outline=ink, width=3)
        # Rear spare wheel + sloped wedge hull
        draw.ellipse([42, 126, 74, 160], fill=ink, outline=ink, width=2)
        draw.ellipse([50, 134, 66, 152], fill=ivory)
        draw.polygon([(58, 128), (164, 126), (210, 152), (206, 174), (56, 174)], fill=f_base, outline=ink, width=3)
        draw.polygon([(64, 132), (160, 130), (192, 148), (64, 148)], fill=f_light)
        # Cream bonnet chevron & windshield
        draw.polygon([(156, 134), (198, 152), (176, 158), (144, 142)], fill=cream, outline=ink, width=2)
        draw.rounded_rectangle([96, 100, 154, 130], radius=8, fill=f_light, outline=ink, width=3)
        draw.rectangle([130, 106, 152, 124], fill=ivory, outline=ink, width=2)
        # Pintle heavy MG facing RIGHT
        draw.rectangle([144, 88, 206, 98], fill=kraft_d, outline=ink, width=2)
        draw.rectangle([120, 92, 148, 104], fill=kraft, outline=ink, width=2)
        # Heavy chunky ink tires + ivory hubcaps
        for wx in (86, 176):
            draw.ellipse([wx - 24, 158, wx + 24, 206], fill=ink)
            draw.ellipse([wx - 11, 171, wx + 11, 193], fill=ivory, outline=ink, width=2)
        return canvas

    if unit_type == "LT":
        # Chibi layered cardstock cruiser tank facing RIGHT
        draw.rounded_rectangle([38, 198, 218, 226], radius=9, fill=kraft, outline=ink, width=3)
        # Treads + 4 roadwheels
        draw.rounded_rectangle([48, 152, 202, 202], radius=16, fill=ink)
        draw.rounded_rectangle([56, 160, 194, 194], radius=12, fill=kraft_d, outline=ink, width=2)
        for wx in (76, 108, 140, 172):
            draw.ellipse([wx - 11, 166, wx + 11, 188], fill=kraft, outline=ink, width=2)
            draw.ellipse([wx - 4, 173, wx + 4, 181], fill=ivory)
        # Armor hull + skirt seam
        draw.polygon([(50, 126), (198, 126), (208, 152), (46, 152)], fill=f_base, outline=ink, width=3)
        draw.rectangle([62, 134, 192, 142], fill=f_dark)
        # Prominent turret + cream gun barrel & muzzle brake
        draw.rounded_rectangle([84, 82, 166, 128], radius=14, fill=f_light, outline=ink, width=3)
        draw.rounded_rectangle([96, 68, 128, 86], radius=5, fill=cream, outline=ink, width=2)
        draw.rectangle([162, 96, 224, 112], fill=cream, outline=ink, width=3)
        draw.rounded_rectangle([216, 92, 232, 116], radius=3, fill=kraft, outline=ink, width=2)
        # Rear cream exhaust pack
        draw.rounded_rectangle([54, 104, 82, 126], radius=4, fill=kraft, outline=ink, width=2)
        return canvas

    if unit_type == "HOW":
        # Open-topped SPG howitzer with steep elevated long cream barrel
        draw.rounded_rectangle([40, 198, 216, 226], radius=9, fill=kraft, outline=ink, width=3)
        # Rear recoil spade + tracks
        draw.polygon([(40, 168), (58, 156), (56, 200), (36, 200)], fill=kraft_d, outline=ink, width=2)
        draw.rounded_rectangle([54, 154, 202, 202], radius=15, fill=ink)
        for wx in (80, 112, 144, 176):
            draw.ellipse([wx - 11, 167, wx + 11, 189], fill=kraft, outline=ink, width=2)
        # Armored chassis & gun shield
        draw.polygon([(58, 122), (192, 122), (204, 154), (54, 154)], fill=f_base, outline=ink, width=3)
        draw.polygon([(112, 86), (156, 86), (170, 122), (96, 122)], fill=f_light, outline=ink, width=3)
        draw.rectangle([68, 102, 100, 122], fill=cream, outline=ink, width=2)  # stowed ammo crate
        # Long elevated 38deg barrel pointing upper RIGHT
        draw.polygon([(136, 104), (218, 42), (228, 54), (146, 116)], fill=cream, outline=ink, width=3)
        draw.polygon([(208, 44), (224, 34), (234, 46), (218, 58)], fill=kraft, outline=ink, width=2)
        return canvas

    # FLK: Twin-barrel AA tank with foldable dish
    draw.rounded_rectangle([40, 198, 216, 226], radius=9, fill=kraft, outline=ink, width=3)
    draw.rounded_rectangle([50, 154, 202, 202], radius=15, fill=ink)
    for wx in (76, 108, 140, 172):
        draw.ellipse([wx - 11, 167, wx + 11, 189], fill=ivory, outline=ink, width=2)
    draw.polygon([(52, 124), (196, 124), (206, 154), (48, 154)], fill=f_base, outline=ink, width=3)
    draw.rounded_rectangle([86, 86, 166, 124], radius=10, fill=f_light, outline=ink, width=3)
    # Folded radar dish at back-left of turret
    draw.chord([62, 54, 114, 102], 125, 315, fill=ivory, outline=ink, width=3)
    # Dual elevated AA cannon tubes pointing upper RIGHT
    draw.polygon([(148, 92), (214, 52), (222, 61), (156, 102)], fill=cream, outline=ink, width=3)
    draw.polygon([(156, 104), (220, 66), (226, 74), (162, 112)], fill=kraft, outline=ink, width=3)
    return canvas


def _draw_fallback_vehicle(unit_type: str, faction: str, direction: str) -> Image.Image:
    if unit_type in ("INF", "EXO", "SCT", "LT", "HOW", "FLK"):
        canvas = _draw_diecut_frontline_unit(unit_type, faction)
        if direction == "left":
            canvas = ImageOps.mirror(canvas)
        return apply_cotton_grain_and_diecut(canvas, rim_px=3)

    w, h = 256, 256
    canvas = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    dark, base, light = FACTION_RAMPS[faction]

    # Folded kraft paper standee plinth at base
    if unit_type != "GUN":
        draw.rounded_rectangle([42, 206, 214, 236], radius=10, fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=3)
        draw.line([48, 210, 208, 210], fill=(*IVORY_RGB, 255), width=2)

    # Cream backing cardstock slab
    draw.rounded_rectangle([48, 46, 208, 212], radius=14, fill=(*CREAM_RGB, 255), outline=(*INK_RGB, 255), width=3)

    # Folded inner cardstock armor shield (faction color)
    draw.rounded_rectangle([60, 58, 196, 198], radius=10, fill=(*base, 255), outline=(*INK_RGB, 255), width=2)
    draw.polygon([(64, 62), (192, 62), (186, 76), (70, 76)], fill=(*light, 255))
    draw.polygon([(64, 184), (192, 184), (194, 196), (62, 196)], fill=(*dark, 255))

    # Printed #3A2A1E mechanical silhouette facing RIGHT cleanly on card center
    if unit_type == "SUP":
        draw.rounded_rectangle([84, 108, 152, 158], radius=5, fill=(*IVORY_RGB, 255), outline=(*INK_RGB, 255), width=3)
        draw.rectangle([152, 120, 182, 158], fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=3)
        draw.line([104, 120, 104, 146], fill=(*dark, 255), width=3)
        draw.line([92, 133, 116, 133], fill=(*dark, 255), width=3)
        draw.rounded_rectangle([88, 160, 178, 174], radius=6, fill=(*INK_RGB, 255))
    elif unit_type == "HOV":
        draw.polygon([(76, 142), (184, 142), (172, 166), (88, 166)], fill=(*CREAM_RGB, 255), outline=(*INK_RGB, 255), width=3)
        draw.rounded_rectangle([94, 116, 154, 142], radius=6, fill=(*light, 255), outline=(*INK_RGB, 255), width=3)
        draw.rectangle([148, 122, 184, 131], fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=2)
        draw.ellipse([78, 108, 100, 136], fill=(*KRAFT_DEEP_RGB, 255), outline=(*INK_RGB, 255), width=2)
    elif unit_type == "WLK":
        draw.rounded_rectangle([96, 86, 158, 132], radius=8, fill=(*light, 255), outline=(*INK_RGB, 255), width=3)
        draw.line([106, 132, 86, 176], fill=(*INK_RGB, 255), width=7)
        draw.line([148, 132, 168, 176], fill=(*INK_RGB, 255), width=7)
        draw.line([122, 132, 116, 180], fill=(*KRAFT_DEEP_RGB, 255), width=6)
        draw.line([138, 132, 144, 180], fill=(*KRAFT_DEEP_RGB, 255), width=6)
        draw.rectangle([152, 98, 186, 110], fill=(*CREAM_RGB, 255), outline=(*INK_RGB, 255), width=2)
    elif unit_type == "LEV":
        draw.rounded_rectangle([74, 144, 176, 174], radius=7, fill=(*INK_RGB, 255))
        draw.rectangle([82, 108, 166, 146], fill=(*light, 255), outline=(*INK_RGB, 255), width=3)
        draw.polygon([(172, 128), (190, 140), (190, 174), (170, 174)], fill=(*CREAM_RGB, 255), outline=(*INK_RGB, 255), width=3)
        draw.rectangle([142, 112, 192, 120], fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=2)
        draw.rectangle([142, 122, 192, 130], fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=2)
    elif unit_type == "KAT":
        draw.rounded_rectangle([84, 142, 174, 170], radius=6, fill=(*INK_RGB, 255))
        draw.rectangle([146, 124, 174, 152], fill=(*light, 255), outline=(*INK_RGB, 255), width=3)
        draw.polygon([(82, 122), (144, 88), (154, 108), (92, 142)], fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=3)
        for rx, ry in [(142, 93), (146, 101)]:
            draw.ellipse([rx - 4, ry - 4, rx + 4, ry + 4], fill=(*IVORY_RGB, 255), outline=(*INK_RGB, 255), width=2)
    else:  # GUN airborne cardstock token
        draw.line([80, 88, 176, 88], fill=(*INK_RGB, 255), width=5)
        draw.line([124, 88, 124, 106], fill=(*INK_RGB, 255), width=4)
        draw.polygon([(78, 126), (110, 116), (176, 116), (152, 146), (104, 146)], fill=(*light, 255), outline=(*INK_RGB, 255), width=3)
        draw.polygon([(148, 119), (172, 121), (156, 136), (142, 136)], fill=(*IVORY_RGB, 255), outline=(*INK_RGB, 255), width=2)
        draw.line([74, 114, 84, 132], fill=(*INK_RGB, 255), width=3)
        draw.line([106, 146, 102, 158], fill=(*INK_RGB, 255), width=3)
        draw.line([144, 146, 148, 158], fill=(*INK_RGB, 255), width=3)

    if direction == "left":
        canvas = ImageOps.mirror(canvas)

    return apply_cotton_grain_and_diecut(canvas, rim_px=3)


def generate_fallback_unit_tokens(out_dir: Path, unit_types: Iterable[str]) -> dict[str, tuple[Path, int]]:
    out_dir.mkdir(parents=True, exist_ok=True)
    generated: dict[str, tuple[Path, int]] = {}
    for unit_type in unit_types:
        anchor_y = 224 if unit_type != "GUN" else 172
        for faction in ("crimson", "azure", "amber", "verdant", "soot"):
            for direction in ("right", "left"):
                key = f"{unit_type}_{faction}_{direction}"
                out_path = out_dir / f"{key}.png"
                img = _draw_fallback_vehicle(unit_type, faction, direction)
                img.save(out_path, "PNG")
                generated[key] = (out_path, anchor_y)
    return generated


def generate_desk_props(out_dir: Path) -> dict[str, tuple[Path, int]]:
    out_dir.mkdir(parents=True, exist_ok=True)
    props: dict[str, tuple[Path, int]] = {}

    # 1. Blank kraft price/briefing tag
    tag = Image.new("RGBA", (220, 140), (0, 0, 0, 0))
    td = ImageDraw.Draw(tag)
    td.polygon([(24, 34), (166, 20), (194, 58), (172, 106), (30, 118)], fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=2)
    td.ellipse([162, 54, 176, 68], fill=(0, 0, 0, 0), outline=(*INK_RGB, 255), width=2)
    tag_out = apply_cotton_grain_and_diecut(tag, rim_px=2)
    tag_path = out_dir / "prop_kraft_tag.png"
    tag_out.save(tag_path, "PNG")
    props["desk_prop_kraft_tag"] = (tag_path, 124)

    # 2. Translucent grid washi strip
    washi = Image.new("RGBA", (280, 96), (0, 0, 0, 0))
    wd = ImageDraw.Draw(washi)
    pts = [(16, 28), (264, 20), (258, 42), (266, 66), (22, 74), (26, 50)]
    wd.polygon(pts, fill=(*CREAM_RGB, 225), outline=(*KRAFT_DEEP_RGB, 220), width=1)
    for gx in range(32, 254, 22):
        wd.line([gx, 24, gx + 2, 70], fill=(*KRAFT_DEEP_RGB, 140), width=1)
    for gy in (38, 56):
        wd.line([20, gy, 260, gy - 4], fill=(*KRAFT_DEEP_RGB, 140), width=1)
    washi_path = out_dir / "prop_washi_strip.png"
    washi.save(washi_path, "PNG")
    props["desk_prop_washi_strip"] = (washi_path, 86)

    # 3. Blank Polaroid cardstock frame (NO portrait/face inside)
    pol = Image.new("RGBA", (200, 232), (0, 0, 0, 0))
    pd = ImageDraw.Draw(pol)
    pd.rounded_rectangle([14, 14, 186, 218], radius=4, fill=(*IVORY_RGB, 255), outline=(*INK_RGB, 255), width=2)
    pd.rectangle([28, 28, 172, 168], fill=(*KRAFT_RGB, 255), outline=(*INK_RGB, 255), width=2)
    pol_out = apply_cotton_grain_and_diecut(pol, rim_px=1)
    pol_path = out_dir / "prop_polaroid_blank.png"
    pol_out.save(pol_path, "PNG")
    props["desk_prop_polaroid_blank"] = (pol_path, 218)

    return props


def build_contact_sheet(items: list[tuple[str, Path]], out_path: Path, cols: int = 5) -> None:
    if not items:
        return
    cell_w, cell_h = 220, 240
    rows = math.ceil(len(items) / cols)
    sheet = Image.new("RGB", (cols * cell_w + 24, rows * cell_h + 24), (232, 218, 195))
    draw = ImageDraw.Draw(sheet)

    for i, (label, path) in enumerate(items):
        col = i % cols
        row = i // cols
        x0 = 12 + col * cell_w
        y0 = 12 + row * cell_h
        draw.rounded_rectangle([x0 + 6, y0 + 6, x0 + cell_w - 6, y0 + cell_h - 6], radius=6, fill=CREAM_RGB, outline=KRAFT_DEEP_RGB, width=2)
        if path.exists():
            with Image.open(path) as im:
                thumb = im.convert("RGBA")
                thumb.thumbnail((cell_w - 28, cell_h - 48), Image.Resampling.LANCZOS)
                tx = x0 + (cell_w - thumb.width) // 2
                ty = y0 + 14 + ((cell_h - 48) - thumb.height) // 2
                sheet.paste(thumb, (tx, ty), thumb)
        draw.text((x0 + 14, y0 + cell_h - 26), label[:26], fill=INK_RGB)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "PNG")
