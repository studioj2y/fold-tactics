"""Chroma-Key (#00A8E8) cutout pipeline & manifest generator for IronStack.

Uses Python 3.10 stdlib + Pillow (PIL), with numpy available when needed.
"""

from __future__ import annotations

import argparse
from collections import deque
import json
import os
from pathlib import Path
import sys
import tempfile

from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageOps

sys.path.insert(0, str(Path(__file__).resolve().parent))
from generate_standee_tokens import (  # noqa: E402
    CREAM_RGB,
    FACTION_RAMPS,
    INK_RGB,
    IVORY_RGB,
    KRAFT_DEEP_RGB,
    KRAFT_RGB,
    apply_cotton_grain_and_diecut,
    build_contact_sheet,
    encode_alpha_mask64,
    generate_desk_props,
    generate_fallback_unit_tokens,
)

ROOT = Path(__file__).resolve().parents[2]
RAW_TERRAIN_DIR = ROOT / "assets" / "paper_raw" / "terrain"
RAW_UNIT_DIR = ROOT / "assets" / "paper_raw" / "units"
RAW_PORTRAIT_DIR = ROOT / "assets" / "portraits_raw"
OUT_BASE = ROOT / "public" / "assets" / "paper"
OUT_PORTRAIT_DIR = ROOT / "public" / "assets" / "portraits"
MANIFEST_PATH = ROOT / "src" / "generated" / "paperManifest.ts"

ALL_COS = (
    "blaze",
    "dolly",
    "celine",
    "noah",
    "claudia",
    "seven",
    "hilda",
    "robin",
    "ariel",
    "cinder",
    "cog",
    "zero",
)
CO_FACTIONS = {
    "blaze": "crimson",
    "dolly": "crimson",
    "celine": "azure",
    "noah": "azure",
    "claudia": "amber",
    "seven": "amber",
    "hilda": "verdant",
    "robin": "verdant",
    "ariel": "azure",
    "cinder": "soot",
    "cog": "soot",
    "zero": "soot",
}

PORTRAIT_MOOD_VARIANTS = ("default", "happy", "serious", "shocked")
PORTRAIT_VARIANTS = ("default", "happy", "serious", "shocked", "power")
OPTIONAL_PORTRAIT_VARIANTS = ("happy", "serious", "shocked", "power")
POWER_PORTRAIT_SIZE = (768, 576)

TERRAIN_STANDARDS = [
    ("mountain_a", (256, 256), 240, False),
    ("mountain_b", (256, 256), 240, False),
    ("forest_a", (256, 256), 238, False),
    ("forest_b", (256, 256), 238, False),
    ("drawbridge_arch", (320, 256), 228, False),
    ("pipe_wall", (320, 256), 236, False),
    ("pipe_seam", (320, 256), 236, False),
    ("city", (256, 256), 238, True),
    ("factory", (256, 256), 238, True),
    ("airport", (256, 256), 238, True),
    ("com_tower", (256, 256), 238, True),
    ("hq", (256, 256), 238, True),
    ("prop_smoke_puff", (192, 192), 160, False),
    ("prop_radar_dish", (192, 192), 168, False),
]

ALL_UNITS = ("INF", "EXO", "SCT", "SUP", "LT", "HOV", "WLK", "LEV", "HOW", "KAT", "FLK", "GUN")
ALL_FACTIONS = ("crimson", "azure", "amber", "verdant", "soot")


def _find_raw_image(directory: Path, stem: str) -> Path | None:
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        cand = directory / f"{stem}{ext}"
        if cand.exists():
            return cand
    return None


def chroma_key_cyan(
    rgb_img: Image.Image,
    max_work_dim: int = 420,
    *,
    strict_inner_cyan: bool = False,
    choke_ivory_fringe: bool = False,
) -> Image.Image:
    """Flood-fill remove flat #00A8E8 cyan background + inner holes + despill fringes."""
    if rgb_img.mode in ("RGBA", "LA") or "transparency" in rgb_img.info:
        rgba_in = rgb_img.convert("RGBA")
        cyan_bg = Image.new("RGBA", rgba_in.size, (0, 168, 232, 255))
        work = Image.alpha_composite(cyan_bg, rgba_in).convert("RGB")
    else:
        work = rgb_img.convert("RGB")
    max_dim = max(work.size)
    if max_dim > max_work_dim:
        scale = float(max_work_dim) / max_dim
        work = work.resize(
            (max(1, int(round(work.width * scale))), max(1, int(round(work.height * scale)))),
            Image.Resampling.LANCZOS,
        )

    w, h = work.size
    px = work.tobytes()
    total = w * h

    corner_samples: list[tuple[int, int, int]] = []
    for cx, cy in ((0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1)):
        cp = (cy * w + cx) * 3
        cr, cg, cb = px[cp], px[cp + 1], px[cp + 2]
        if (cb - cr) > 25 and (cg - cr) > 10:
            corner_samples.append((cr, cg, cb))

    def is_cyan_domain(idx: int) -> bool:
        p = idx * 3
        r, g, b = px[p], px[p + 1], px[p + 2]
        if (b - r) > 26 and (g - r) > 10 and r < 108 and b > 74:
            return True
        if (b - r) > 25 and (g - r) > 10:
            for cr, cg, cb in corner_samples:
                if abs(r - cr) + abs(g - cg) + abs(b - cb) <= 60:
                    return True
        return False

    def is_pure_inner_cyan(idx: int) -> bool:
        p = idx * 3
        r, g, b = px[p], px[p + 1], px[p + 2]
        if strict_inner_cyan:
            return r < 54 and b > 180 and (b - g) > 26 and (b - r) > 125
        return r < 68 and b > 132 and (b - r) > 70 and (g - r) > 38

    ext = bytearray(total)
    q: deque[int] = deque()

    for x in range(w):
        for y in (0, h - 1):
            idx = y * w + x
            if not ext[idx] and is_cyan_domain(idx):
                ext[idx] = 1
                q.append(idx)
    for y in range(1, h - 1):
        for x in (0, w - 1):
            idx = y * w + x
            if not ext[idx] and is_cyan_domain(idx):
                ext[idx] = 1
                q.append(idx)

    while q:
        idx = q.popleft()
        cx = idx % w
        cy = idx // w
        if cx > 0:
            n = idx - 1
            if not ext[n] and is_cyan_domain(n):
                ext[n] = 1
                q.append(n)
        if cx + 1 < w:
            n = idx + 1
            if not ext[n] and is_cyan_domain(n):
                ext[n] = 1
                q.append(n)
        if cy > 0:
            n = idx - w
            if not ext[n] and is_cyan_domain(n):
                ext[n] = 1
                q.append(n)
        if cy + 1 < h:
            n = idx + w
            if not ext[n] and is_cyan_domain(n):
                ext[n] = 1
                q.append(n)

    # Interior enclosed cyan holes (e.g., wheel arches / truss windows)
    hq: deque[int] = deque()
    for idx in range(total):
        if not ext[idx] and is_pure_inner_cyan(idx):
            ext[idx] = 1
            hq.append(idx)
    while hq:
        idx = hq.popleft()
        cx = idx % w
        cy = idx // w
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                n = ny * w + nx
                if not ext[n]:
                    np_ = n * 3
                    r, g, b = px[np_], px[np_ + 1], px[np_ + 2]
                    if strict_inner_cyan:
                        if r < 95 and b > 165 and (b - g) > 22 and (b - r) > 95:
                            ext[n] = 1
                            hq.append(n)
                    elif (b - r) > 36 and (g - r) > 18 and r < 82:
                        ext[n] = 1
                        hq.append(n)

    alpha = bytearray(0 if ext[i] else 255 for i in range(total))
    ext_img = Image.frombytes("L", (w, h), bytes(255 if ext[i] else 0 for i in range(total)))
    dil = ext_img.filter(ImageFilter.MaxFilter(9 if choke_ivory_fringe else 5)).tobytes()

    rgba_bytes = bytearray(total * 4)
    for i in range(total):
        sp = i * 3
        dp = i * 4
        r, g, b = px[sp], px[sp + 1], px[sp + 2]
        av = alpha[i]
        if av > 0 and dil[i] > 127 and not ext[i]:
            if choke_ivory_fringe and (b - r) > 24 and (g - r) > 12 and (b - g) > 10:
                av = 0
            elif choke_ivory_fringe and (b - r) > 8 and (g - r) > 6 and (b - g) > 4:
                b = min(b, r)
                g = min(g, r + 4)
            else:
                cyan_excess = b - max(r, int(g * 0.85))
                if cyan_excess > 18 and r < 96:
                    av = 0
                elif (b - r) > 16 and (g - r) > 14:
                    cap = int(max(r, g) * 0.92 + 8)
                    b = min(b, cap)
        rgba_bytes[dp] = r
        rgba_bytes[dp + 1] = g
        rgba_bytes[dp + 2] = b
        rgba_bytes[dp + 3] = av
        if choke_ivory_fringe and av == 0:
            rgba_bytes[dp], rgba_bytes[dp + 1], rgba_bytes[dp + 2] = IVORY_RGB

    if choke_ivory_fringe:
        seen = bytearray(total)
        for seed in range(total):
            if rgba_bytes[seed * 4 + 3] == 0 or seen[seed]:
                continue
            comp: list[int] = [seed]
            seen[seed] = 1
            pos = 0
            while pos < len(comp):
                cur = comp[pos]
                pos += 1
                cx = cur % w
                cy = cur // w
                if cx > 0 and rgba_bytes[(cur - 1) * 4 + 3] > 0 and not seen[cur - 1]:
                    seen[cur - 1] = 1
                    comp.append(cur - 1)
                if cx + 1 < w and rgba_bytes[(cur + 1) * 4 + 3] > 0 and not seen[cur + 1]:
                    seen[cur + 1] = 1
                    comp.append(cur + 1)
                if cy > 0 and rgba_bytes[(cur - w) * 4 + 3] > 0 and not seen[cur - w]:
                    seen[cur - w] = 1
                    comp.append(cur - w)
                if cy + 1 < h and rgba_bytes[(cur + w) * 4 + 3] > 0 and not seen[cur + w]:
                    seen[cur + w] = 1
                    comp.append(cur + w)
            if len(comp) < 64:
                for p_idx in comp:
                    rgba_bytes[p_idx * 4 + 3] = 0
                    rgba_bytes[p_idx * 4 : p_idx * 4 + 3] = bytes(IVORY_RGB)

    out = Image.frombytes("RGBA", (w, h), bytes(rgba_bytes))
    # Smooth 1px edge alpha fade (never bleed alpha back out onto stripped cyan pixels when defringing)
    raw_a = out.getchannel("A")
    sm_a = raw_a.filter(ImageFilter.GaussianBlur(0.55))
    if choke_ivory_fringe:
        sm_a = ImageChops.darker(raw_a, sm_a)
    out.putalpha(sm_a)
    return out


def normalize_to_canvas(rgba: Image.Image, target_size: tuple[int, int], anchor_y: int) -> Image.Image:
    bbox = rgba.getbbox()
    if bbox is None:
        return Image.new("RGBA", target_size, (0, 0, 0, 0))
    cropped = rgba.crop(bbox)
    tw, th = target_size
    max_w = int(tw * 0.84)
    max_h = max(32, anchor_y - int(th * 0.08))
    scale = min(max_w / max(1, cropped.width), max_h / max(1, cropped.height))
    nw = max(1, int(round(cropped.width * scale)))
    nh = max(1, int(round(cropped.height * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", target_size, (0, 0, 0, 0))
    ox = (tw - nw) // 2
    oy = max(0, anchor_y - nh)
    canvas.paste(resized, (ox, oy), resized)
    return canvas


def recolor_terracotta_cardstock(rgba: Image.Image, faction: str) -> Image.Image:
    """Shift terracotta-red primary painted cardstock (#C85652 family) cleanly to target faction while preserving kraft/cream/ink."""
    if faction == "crimson":
        return rgba.copy()
    w, h = rgba.size
    raw = bytearray(rgba.tobytes())
    dark, base, light = FACTION_RAMPS[faction]
    total = w * h

    for i in range(total):
        p = i * 4
        if raw[p + 3] < 24:
            continue
        r, g, b = raw[p], raw[p + 1], raw[p + 2]
        rg_gap = r - g
        rb_gap = r - b
        gb_gap = max(0, g - b)
        # Exclude kraft tanpaper (where g-b is large relative to r-g) and dark ink strokes
        if r > 86 and rg_gap > 26 and rb_gap > 30 and rg_gap > 1.25 * gb_gap:
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            ratio = lum / 132.0
            if ratio < 0.90:
                t = max(0.0, min(1.0, (ratio - 0.55) / 0.35))
                nr = dark[0] * (1.0 - t) + base[0] * t
                ng = dark[1] * (1.0 - t) + base[1] * t
                nb = dark[2] * (1.0 - t) + base[2] * t
            else:
                t = max(0.0, min(1.0, (ratio - 0.90) / 0.38))
                nr = base[0] * (1.0 - t) + light[0] * t
                ng = base[1] * (1.0 - t) + light[1] * t
                nb = base[2] * (1.0 - t) + light[2] * t
            # Preserve subtle cardstock surface luminance variation
            blend = 0.86
            raw[p] = int(max(24, min(249, nr * blend + lum * (1.0 - blend) * 0.25)))
            raw[p + 1] = int(max(20, min(247, ng * blend + lum * (1.0 - blend) * 0.25)))
            raw[p + 2] = int(max(18, min(244, nb * blend + lum * (1.0 - blend) * 0.25)))

    return Image.frombytes("RGBA", (w, h), bytes(raw))


def _synthesize_placeholder_terrain(name: str, target_size: tuple[int, int]) -> Image.Image:
    """Rich layered pure-Pillow cardstock terrain/building/prop cutouts when raw AI sheets are absent."""
    w, h = target_size
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    ink = (*INK_RGB, 255)
    cream = (*CREAM_RGB, 255)
    ivory = (*IVORY_RGB, 255)
    kraft = (*KRAFT_RGB, 255)
    kraft_d = (*KRAFT_DEEP_RGB, 255)
    sage_l = (128, 158, 92, 255)
    sage_m = (104, 134, 72, 255)
    sage_d = (76, 102, 54, 255)
    # Terracotta crimson[1] used ONLY on roofs/banners/seam core so recolor_terracotta_cardstock tints cleanly
    tc_base = (*FACTION_RAMPS["crimson"][1], 255)
    tc_light = (*FACTION_RAMPS["crimson"][2], 255)
    tc_dark = (*FACTION_RAMPS["crimson"][0], 255)

    if name == "mountain_a":
        d.rounded_rectangle([26, h - 42, w - 26, h - 18], radius=8, fill=kraft, outline=ink, width=3)
        # Rear secondary peak + sunlit/shaded pleated facets
        d.polygon([(112, h - 32), (186, 64), (w - 30, h - 32)], fill=sage_d, outline=ink, width=3)
        d.polygon([(112, h - 32), (186, 64), (168, h - 32)], fill=sage_m)
        d.polygon([(164, 98), (186, 64), (206, 98), (192, 92), (176, 102)], fill=ivory, outline=ink, width=2)
        # Tall main origami peak
        d.polygon([(30, h - 28), (112, 30), (192, h - 28)], fill=sage_m, outline=ink, width=3)
        d.polygon([(30, h - 28), (112, 30), (112, h - 28)], fill=sage_l)
        d.line([112, 30, 112, h - 28], fill=ink, width=2)
        d.polygon([(82, 86), (112, 30), (140, 86), (124, 76), (108, 90), (96, 78)], fill=ivory, outline=ink, width=2)
    elif name == "mountain_b":
        d.rounded_rectangle([28, h - 42, w - 28, h - 18], radius=8, fill=kraft, outline=ink, width=3)
        d.polygon([(32, h - 28), (84, 78), (138, h - 28)], fill=sage_l, outline=ink, width=3)
        d.polygon([(64, 114), (84, 78), (104, 114)], fill=ivory, outline=ink, width=2)
        d.polygon([(78, h - 28), (154, 34), (224, h - 28)], fill=sage_d, outline=ink, width=3)
        d.polygon([(78, h - 28), (154, 34), (150, h - 28)], fill=sage_m, outline=ink, width=2)
        d.polygon([(122, 88), (154, 34), (184, 88), (164, 80), (142, 92)], fill=ivory, outline=ink, width=2)
    elif name == "forest_a":
        d.rounded_rectangle([30, h - 40, w - 30, h - 18], radius=9, fill=kraft, outline=ink, width=3)
        trees = [(78, h - 30, 0.78, sage_m), (180, h - 30, 0.80, sage_d), (128, h - 26, 1.0, sage_l)]
        for cx, by, sc, col in trees:
            for tier_idx in range(3):
                y_bot = by - int((24 + tier_idx * 34) * sc)
                y_top = y_bot - int(58 * sc)
                hw = int((44 - tier_idx * 9) * sc)
                d.polygon([(cx - hw, y_bot), (cx, y_top), (cx + hw, y_bot)], fill=col, outline=ink, width=2)
                d.line([cx, y_top, cx, y_bot], fill=kraft_d, width=2)
    elif name == "forest_b":
        d.rounded_rectangle([32, h - 40, w - 32, h - 18], radius=9, fill=kraft, outline=ink, width=3)
        # Central tall slotted pine + twin rounded olive cardstock canopies
        for cx, by, r, col in [(74, h - 62, 34, sage_l), (184, h - 66, 36, sage_m)]:
            d.rectangle([cx - 6, by, cx + 6, h - 28], fill=kraft_d, outline=ink, width=2)
            d.ellipse([cx - r, by - r - 12, cx + r, by + r - 14], fill=col, outline=ink, width=3)
        cx, by = 128, h - 26
        for tier_idx in range(3):
            y_bot = by - (22 + tier_idx * 32)
            y_top = y_bot - 54
            hw = 40 - tier_idx * 8
            d.polygon([(cx - hw, y_bot), (cx, y_top), (cx + hw, y_bot)], fill=sage_d, outline=ink, width=2)
    elif name == "city":
        d.rounded_rectangle([28, h - 40, w - 28, h - 18], radius=8, fill=kraft, outline=ink, width=3)
        # Left low townhouse
        d.rectangle([42, h - 118, 114, h - 32], fill=cream, outline=ink, width=3)
        d.polygon([(36, h - 118), (78, h - 156), (120, h - 118)], fill=tc_base, outline=ink, width=3)
        # Taller right townhouse block
        d.rectangle([108, h - 144, 214, h - 32], fill=ivory, outline=ink, width=3)
        d.polygon([(100, h - 144), (161, h - 190), (222, h - 144)], fill=tc_light, outline=ink, width=3)
        d.rectangle([152, h - 198, 170, h - 180], fill=kraft_d, outline=ink, width=2)
        for wx, wy in [(58, h - 100), (82, h - 100), (128, h - 126), (156, h - 126), (184, h - 126), (128, h - 94), (156, h - 94), (184, h - 94)]:
            d.rectangle([wx, wy, wx + 14, wy + 18], fill=ink)
        d.rounded_rectangle([148, h - 62, 174, h - 32], radius=8, fill=kraft_d, outline=ink, width=2)
    elif name == "factory":
        d.rounded_rectangle([26, h - 40, w - 26, h - 18], radius=8, fill=kraft, outline=ink, width=3)
        # Twin smokestacks behind hall
        for sx in (154, 186):
            d.rectangle([sx, 44, sx + 22, h - 96], fill=kraft_d, outline=ink, width=3)
            d.rectangle([sx - 3, 42, sx + 25, 52], fill=tc_dark, outline=ink, width=2)
        # Sawtooth cardstock industrial hall
        d.rectangle([40, h - 134, 198, h - 32], fill=cream, outline=ink, width=3)
        for tooth_x in (40, 92, 144):
            d.polygon([(tooth_x, h - 134), (tooth_x + 48, h - 166), (tooth_x + 54, h - 134)], fill=tc_base, outline=ink, width=3)
        # Wide factory bay doorway + lintel stripe
        d.rectangle([58, h - 118, 134, h - 108], fill=tc_base, outline=ink, width=2)
        d.chord([62, h - 94, 130, h - 22], 180, 360, fill=ink)
        d.rectangle([150, h - 108, 182, h - 82], fill=ivory, outline=ink, width=2)
    elif name == "airport":
        d.rounded_rectangle([26, h - 40, w - 26, h - 18], radius=8, fill=kraft, outline=ink, width=3)
        # Curved hangar barrel vault
        d.chord([40, h - 136, 168, h - 24], 180, 360, fill=ivory, outline=ink, width=3)
        d.rectangle([40, h - 96, 168, h - 32], fill=cream, outline=ink, width=3)
        d.polygon([(50, h - 102), (158, h - 102), (150, h - 118), (58, h - 118)], fill=tc_base, outline=ink, width=2)
        d.rectangle([64, h - 80, 144, h - 32], fill=ink)
        # Control tower on right
        d.rectangle([166, h - 168, 196, h - 32], fill=kraft, outline=ink, width=3)
        d.polygon([(150, h - 168), (212, h - 168), (204, h - 196), (158, h - 196)], fill=tc_light, outline=ink, width=3)
        d.rectangle([162, h - 188, 200, h - 174], fill=ivory, outline=ink, width=2)
        d.line([181, h - 196, 181, h - 216], fill=ink, width=3)
    elif name == "com_tower":
        d.rounded_rectangle([32, h - 40, w - 32, h - 18], radius=8, fill=kraft, outline=ink, width=3)
        d.rectangle([62, h - 92, 194, h - 32], fill=cream, outline=ink, width=3)
        d.polygon([(62, h - 92), (194, h - 92), (176, h - 108), (80, h - 108)], fill=tc_base, outline=ink, width=2)
        # Tapered lattice cardstock spire
        d.polygon([(94, h - 106), (118, 42), (138, 42), (162, h - 106)], fill=ivory, outline=ink, width=3)
        d.line([104, h - 126, 152, h - 126], fill=ink, width=3)
        d.line([110, h - 156, 146, h - 156], fill=ink, width=3)
        d.polygon([(130, 42), (180, 56), (130, 74)], fill=tc_base, outline=ink, width=3)
    elif name == "hq":
        d.rounded_rectangle([24, h - 40, w - 24, h - 18], radius=8, fill=kraft, outline=ink, width=3)
        # Stepped fortress wings
        d.rectangle([44, h - 118, 212, h - 32], fill=cream, outline=ink, width=3)
        d.rectangle([72, h - 164, 184, h - 98], fill=ivory, outline=ink, width=3)
        # Terracotta grand citadel roof & crest
        d.polygon([(38, h - 118), (74, h - 140), (74, h - 118)], fill=tc_base, outline=ink, width=3)
        d.polygon([(182, h - 118), (182, h - 140), (218, h - 118)], fill=tc_base, outline=ink, width=3)
        d.polygon([(64, h - 164), (128, 36), (192, h - 164)], fill=tc_light, outline=ink, width=3)
        d.polygon([(128, 36), (168, 52), (128, 70)], fill=tc_base, outline=ink, width=3)
        d.line([128, 26, 128, 42], fill=ink, width=3)
        # Grand arched command gate
        d.chord([104, h - 102, 152, h - 22], 180, 360, fill=ink)
    elif name == "drawbridge_arch":
        # Truss cardstock bridge cutout spanning pipe/river width
        d.rounded_rectangle([18, h - 72, w - 18, h - 30], radius=6, fill=kraft, outline=ink, width=3)
        d.polygon([(26, h - 72), (76, h - 138), (w - 76, h - 138), (w - 26, h - 72), (w - 50, h - 72), (w - 86, h - 118), (86, h - 118), (50, h - 72)], fill=cream, outline=ink, width=3)
        for bx in (96, 140, 184, 224):
            d.line([bx, h - 118, bx, h - 72], fill=ink, width=3)
    elif name == "pipe_wall":
        d.rounded_rectangle([14, h - 122, w - 14, h - 30], radius=18, fill=kraft_d, outline=ink, width=3)
        d.rectangle([18, h - 114, w - 18, h - 94], fill=kraft)
        for fx in (36, 146, 256):
            d.rounded_rectangle([fx, h - 130, fx + 24, h - 24], radius=6, fill=cream, outline=ink, width=3)
            d.ellipse([fx + 8, h - 84, fx + 16, h - 76], fill=ink)
    elif name == "pipe_seam":
        d.rounded_rectangle([14, h - 122, w - 14, h - 30], radius=18, fill=kraft_d, outline=ink, width=3)
        d.rounded_rectangle([94, h - 136, w - 94, h - 22], radius=10, fill=tc_base, outline=ink, width=3)
        d.polygon([(128, h - 114), (160, h - 126), (192, h - 114), (192, h - 42), (128, h - 42)], fill=tc_light, outline=ink, width=2)
        d.ellipse([144, h - 94, 176, h - 62], fill=ivory, outline=ink, width=3)
    elif name == "prop_smoke_puff":
        d.ellipse([26, 62, 108, 142], fill=cream, outline=ink, width=2)
        d.ellipse([82, 54, 166, 140], fill=cream, outline=ink, width=2)
        d.ellipse([50, 32, 142, 126], fill=ivory, outline=ink, width=3)
    else:  # prop_radar_dish
        d.rectangle([86, 118, 106, 162], fill=kraft_d, outline=ink, width=3)
        d.ellipse([54, 38, 140, 126], fill=cream, outline=ink, width=3)
        d.line([97, 82, 126, 62], fill=ink, width=3)
        d.ellipse([120, 56, 134, 70], fill=ivory, outline=ink, width=2)
    return img


def run_build(allow_missing_raw: bool = True, contact_sheet_path: Path | None = None) -> dict[str, dict]:
    desk_dir = OUT_BASE / "desk"
    terrain_dir = OUT_BASE / "terrain"
    units_dir = OUT_BASE / "units"
    for d in (desk_dir, terrain_dir, units_dir):
        d.mkdir(parents=True, exist_ok=True)

    manifest_entries: dict[str, dict] = {}
    sheet_items: list[tuple[str, Path]] = []

    # 1. Layer-0 Desk stationery props
    for key, (path, anchor_y) in generate_desk_props(desk_dir).items():
        with Image.open(path) as im:
            rgba = im.convert("RGBA")
            manifest_entries[key] = {
                "url": f"/assets/paper/desk/{path.name}",
                "width": rgba.width,
                "height": rgba.height,
                "anchorY": anchor_y,
                "alphaMask64": encode_alpha_mask64(rgba),
            }
            sheet_items.append((key, path))

    # 2. Layer-2 Terrains & Pre-baked 6-state Capturable Buildings
    for name, target_size, anchor_y, is_capturable in TERRAIN_STANDARDS:
        raw_path = _find_raw_image(RAW_TERRAIN_DIR, name)
        if raw_path is not None:
            with Image.open(raw_path) as im:
                keyed = chroma_key_cyan(im)
                base_rgba = normalize_to_canvas(keyed, target_size, anchor_y)
        else:
            if not allow_missing_raw:
                raise FileNotFoundError(f"Missing raw terrain asset: {RAW_TERRAIN_DIR / name}")
            base_rgba = normalize_to_canvas(_synthesize_placeholder_terrain(name, target_size), target_size, anchor_y)

        if is_capturable:
            for fac in ("neutral", *ALL_FACTIONS):
                recolored = recolor_terracotta_cardstock(base_rgba, fac)
                final_img = apply_cotton_grain_and_diecut(recolored, rim_px=3)
                key = f"{name}_{fac}"
                out_path = terrain_dir / f"{key}.png"
                save_compact_png(final_img, out_path)
                manifest_entries[key] = {
                    "url": f"/assets/paper/terrain/{out_path.name}",
                    "width": final_img.width,
                    "height": final_img.height,
                    "anchorY": anchor_y,
                    "alphaMask64": encode_alpha_mask64(final_img),
                }
                if fac in ("neutral", "crimson"):
                    sheet_items.append((key, out_path))
        else:
            final_img = apply_cotton_grain_and_diecut(base_rgba, rim_px=3)
            out_path = terrain_dir / f"{name}.png"
            save_compact_png(final_img, out_path)
            manifest_entries[name] = {
                "url": f"/assets/paper/terrain/{out_path.name}",
                "width": final_img.width,
                "height": final_img.height,
                "anchorY": anchor_y,
                "alphaMask64": encode_alpha_mask64(final_img),
            }
            sheet_items.append((name, out_path))

    # 3. Layer-3 All 12 Units (raw chroma-keyed when present, fallback standees otherwise)
    for unit_id in ALL_UNITS:
        raw_path = _find_raw_image(RAW_UNIT_DIR, unit_id)
        if raw_path is not None:
            with Image.open(raw_path) as im:
                keyed = chroma_key_cyan(im)
                anchor_y = 212 if unit_id == "GUN" else 228
                base_rgba = normalize_to_canvas(keyed, (256, 256), anchor_y)
            for fac in ALL_FACTIONS:
                recolored = recolor_terracotta_cardstock(base_rgba, fac)
                for direction in ("right", "left"):
                    oriented = ImageOps.mirror(recolored) if direction == "left" else recolored
                    final_img = apply_cotton_grain_and_diecut(oriented, rim_px=3)
                    key = f"{unit_id}_{fac}_{direction}"
                    out_path = units_dir / f"{key}.png"
                    save_compact_png(final_img, out_path)
                    manifest_entries[key] = {
                        "url": f"/assets/paper/units/{out_path.name}",
                        "width": final_img.width,
                        "height": final_img.height,
                        "anchorY": anchor_y,
                        "alphaMask64": encode_alpha_mask64(final_img),
                    }
                    if fac == "crimson":
                        sheet_items.append((key, out_path))
        else:
            if not allow_missing_raw:
                raise FileNotFoundError(f"Missing raw unit asset: {RAW_UNIT_DIR / unit_id}")
            fallback = generate_fallback_unit_tokens(units_dir, (unit_id,))
            for key, (out_path, anchor_y) in fallback.items():
                with Image.open(out_path) as im:
                    rgba = im.convert("RGBA")
                    manifest_entries[key] = {
                        "url": f"/assets/paper/units/{out_path.name}",
                        "width": rgba.width,
                        "height": rgba.height,
                        "anchorY": anchor_y,
                        "alphaMask64": encode_alpha_mask64(rgba),
                    }
                if key.endswith("_crimson_right"):
                    sheet_items.append((key, out_path))

    if contact_sheet_path is not None:
        build_contact_sheet(sheet_items, contact_sheet_path, cols=5)

    process_portraits()
    write_ts_manifest(manifest_entries)
    return manifest_entries


def save_compact_png(img: Image.Image, out_path: Path) -> None:
    """Save an RGBA PNG using 256-color palette quantization when it shrinks file size cleanly."""
    import tempfile

    rgba = img.convert("RGBA")
    quantized = rgba.quantize(
        colors=256,
        method=Image.Quantize.FASTOCTREE,
        dither=Image.Dither.NONE,
    )
    fd, tmp_name = tempfile.mkstemp(prefix=".cutout_", suffix=".png", dir=str(out_path.parent))
    os.close(fd)
    tmp_path = Path(tmp_name)
    try:
        quantized.save(tmp_path, "PNG", optimize=True, compress_level=9)
        if tmp_path.stat().st_size > 0:
            os.replace(tmp_path, out_path)
            return
    finally:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
    rgba.save(out_path, "PNG", optimize=True, compress_level=9)


def _clamp_warm_ink_floor(arr: "np.ndarray", mask: "np.ndarray | None" = None) -> "np.ndarray":
    """Clamp RGB channels to warm-ink shadow floor (>= (28, 20, 16)) with zero pure #000000."""
    import numpy as np

    r = np.clip(arr[..., 0], 28, 252)
    g = np.clip(arr[..., 1], 20, 250)
    b = np.clip(arr[..., 2], 16, 246)
    if mask is not None:
        arr[..., 0] = np.where(mask, r, 0)
        arr[..., 1] = np.where(mask, g, 0)
        arr[..., 2] = np.where(mask, b, 0)
    else:
        arr[..., 0] = r
        arr[..., 1] = g
        arr[..., 2] = b
    return arr


def _process_power_portrait(raw_path: Path, out_path: Path) -> None:
    """Extract #00A8E8 chroma-keyed RGBA 768x576 power cut-in portrait with warm-ink floor."""
    import numpy as np

    with Image.open(raw_path) as im:
        keyed = chroma_key_cyan(
            im,
            max_work_dim=POWER_PORTRAIT_SIZE[0],
            strict_inner_cyan=True,
            choke_ivory_fringe=True,
        )

    padded = ImageOps.pad(
        keyed,
        POWER_PORTRAIT_SIZE,
        method=Image.Resampling.LANCZOS,
        color=(0, 0, 0, 0),
    )
    arr = np.asarray(padded, dtype=np.uint8).copy()
    visible_mask = arr[..., 3] > 0
    _clamp_warm_ink_floor(arr, mask=visible_mask)
    Image.fromarray(arr, mode="RGBA").save(out_path, "WEBP", quality=88, method=6)


def process_portraits(
    raw_dir: Path | None = None,
    out_dir: Path | None = None,
) -> list[str]:
    """Process 5-state CO portraits: 512x512 RGB mood WebPs and 768x576 RGBA chroma-keyed power WebPs."""
    import numpy as np

    src_dir = raw_dir or RAW_PORTRAIT_DIR
    dst_dir = out_dir or OUT_PORTRAIT_DIR
    processed: list[str] = []
    if not src_dir.exists():
        return processed

    dst_dir.mkdir(parents=True, exist_ok=True)
    size = 512
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32)
    weave = 0.55 * np.sin(xx * 0.44 + yy * 0.14) + 0.45 * np.sin(yy * 0.46 - xx * 0.12)
    dx = (xx - size * 0.5) / (size * 0.5)
    dy = (yy - size * 0.48) / (size * 0.5)
    radial = np.sqrt(dx * dx + dy * dy)

    for co_id in ALL_COS:
        faction = CO_FACTIONS[co_id]
        faction_base = np.array(FACTION_RAMPS[faction][1], dtype=np.float32)
        for variant in PORTRAIT_VARIANTS:
            stem = co_id if variant == "default" else f"{co_id}_{variant}"
            raw_path = _find_raw_image(src_dir, stem)
            if raw_path is None:
                continue

            out_path = dst_dir / f"{stem}.webp"
            if variant == "power":
                _process_power_portrait(raw_path, out_path)
            else:
                seed = sum((idx + 1) * ord(ch) for idx, ch in enumerate(stem)) + 2026
                rng = np.random.default_rng(seed)
                fine = rng.normal(0.0, 1.0, (size, size)).astype(np.float32)
                coarse_grid = rng.normal(0.0, 1.0, (size // 6, size // 6)).astype(np.float32)
                coarse_img = Image.fromarray(
                    ((coarse_grid + 3.0) / 6.0 * 255.0).clip(0.0, 255.0).astype(np.uint8)
                ).resize((size, size), Image.Resampling.BILINEAR)
                coarse = (np.asarray(coarse_img, dtype=np.float32) / 255.0 - 0.5) * 2.0

                tooth = 0.45 * fine + 0.35 * coarse + 0.25 * weave
                tooth_rgb = np.stack([tooth * 3.8, tooth * 3.5, tooth * 3.0], axis=-1)

                with Image.open(raw_path) as im:
                    resized = im.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
                arr = np.asarray(resized, dtype=np.float32)

                diag_wave = 0.5 + 0.5 * np.sin((xx - yy) * 0.02 + coarse * 2.2)
                edge_mask = np.clip((radial - 0.56) / 0.62, 0.0, 1.0) * (0.4 + 0.6 * diag_wave)
                glazed = arr * (1.0 - edge_mask[..., None] * 0.05) + faction_base * (edge_mask[..., None] * 0.05)
                final_arr = _clamp_warm_ink_floor(glazed + tooth_rgb)

                Image.fromarray(final_arr.astype(np.uint8)).convert("RGB").save(
                    out_path, "WEBP", quality=85, method=6
                )

            legacy_png = dst_dir / f"{stem}.png"
            if legacy_png.exists():
                legacy_png.unlink()
            processed.append(stem)

    return processed


def _collect_portrait_manifest(portraits_dir: Path) -> tuple[list[str], dict[str, list[str]]]:
    if not portraits_dir.exists():
        return [], {}

    optional_suffixes = tuple(f"_{v}" for v in OPTIONAL_PORTRAIT_VARIANTS)
    available_portraits = sorted(
        p.stem
        for p in portraits_dir.glob("*.webp")
        if not p.stem.endswith(optional_suffixes)
    )

    candidate_cos = sorted(set(ALL_COS) | set(available_portraits))
    portrait_variants: dict[str, list[str]] = {}
    for co_id in candidate_cos:
        present: list[str] = []
        for variant in PORTRAIT_VARIANTS:
            filename = f"{co_id}.webp" if variant == "default" else f"{co_id}_{variant}.webp"
            if (portraits_dir / filename).exists():
                present.append(variant)
        if present:
            portrait_variants[co_id] = present

    return available_portraits, portrait_variants


def write_ts_manifest(
    entries: dict[str, dict],
    portraits_dir: Path | None = None,
    manifest_path: Path | None = None,
) -> tuple[list[str], dict[str, list[str]]]:
    target_manifest = manifest_path or MANIFEST_PATH
    target_portraits = portraits_dir or OUT_PORTRAIT_DIR
    target_manifest.parent.mkdir(parents=True, exist_ok=True)
    available_portraits, portrait_variants = _collect_portrait_manifest(target_portraits)
    trimmed_entries = {
        key: {k: v for k, v in val.items() if k != "alphaMask64"}
        for key, val in entries.items()
    }
    lines = [
        "// Auto-generated by tools/paper_pipeline/process_cutouts.py — do not edit manually.",
        "export interface PaperSpriteMeta {",
        "  readonly url: string;",
        "  readonly width: number;",
        "  readonly height: number;",
        "  readonly anchorY: number;",
        "}",
        "",
        "export type CoPortraitVariant = 'default' | 'happy' | 'serious' | 'shocked' | 'power';",
        "",
        "export const AVAILABLE_CO_PORTRAITS: readonly string[] = "
        + json.dumps(available_portraits, ensure_ascii=False)
        + ";",
        "",
        "export const AVAILABLE_CO_PORTRAIT_VARIANTS: Readonly<Record<string, readonly CoPortraitVariant[]>> = "
        + json.dumps(portrait_variants, ensure_ascii=False)
        + ";",
        "",
        "export const PAPER_MANIFEST: Readonly<Record<string, PaperSpriteMeta>> = ",
        json.dumps(trimmed_entries, indent=2, ensure_ascii=False) + ";",
        "",
    ]
    target_manifest.write_text("\n".join(lines), encoding="utf-8")
    return available_portraits, portrait_variants


def run_self_test() -> None:
    """Verify pure-Pillow chroma key, mirror-before-bevel lighting, pre-baked faction output & 5-state portraits."""
    import numpy as np

    # 1. Chroma key test on synthetic #00A8E8 sheet with terracotta tank + interior cyan hole
    test_img = Image.new("RGB", (128, 128), (0, 168, 232))
    td = ImageDraw.Draw(test_img)
    td.rectangle([28, 34, 100, 96], fill=(200, 86, 82))
    td.rectangle([54, 54, 74, 74], fill=(0, 168, 232))  # enclosed cyan loop
    keyed = chroma_key_cyan(test_img)
    ext_alpha = keyed.getpixel((4, 4))[3]
    hole_alpha = keyed.getpixel((64, 64))[3]
    body_alpha = keyed.getpixel((40, 44))[3]

    # 2. Mirror-before-bevel lighting test: flip a flat horizontal silhouette THEN apply upper-left highlight
    flat_card = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    fd = ImageDraw.Draw(flat_card)
    fd.rectangle([24, 24, 104, 104], fill=(88, 130, 166, 255))
    mirrored = ImageOps.mirror(flat_card)
    lit_left = apply_cotton_grain_and_diecut(mirrored, rim_px=3)

    # Compare average luminance along top-left edge pixel (x=25, y=24..100) vs right edge (x=102, y=24..100)
    def col_lum(x: int) -> float:
        s = 0.0
        n = 0
        for y in range(28, 100):
            r, g, b, a = lit_left.getpixel((x, y))
            if a > 200:
                s += 0.299 * r + 0.587 * g + 0.114 * b
                n += 1
        return s / max(1, n)

    left_edge_lum = col_lum(25)
    right_edge_lum = col_lum(102)
    mask_hex = encode_alpha_mask64(lit_left)

    # 3. Single-layer building pre-bake count check (neutral + 5 factions = 6) + 5-state portrait & _power RGBA test
    with tempfile.TemporaryDirectory() as tmp:
        b_variants = [recolor_terracotta_cardstock(keyed, f) for f in ("neutral", *ALL_FACTIONS)]

        tmp_root = Path(tmp)
        tmp_raw = tmp_root / "portraits_raw"
        tmp_out = tmp_root / "portraits_out"
        tmp_manifest = tmp_root / "paperManifest.ts"
        tmp_raw.mkdir(parents=True, exist_ok=True)

        # Synthetic default + happy JPEGs and synthetic #00A8E8 _power PNG with pure #000000 core,
        # an enclosed emerald-mint crystal (#48B87E), and a cyan-ivory fringe edge strip.
        Image.new("RGB", (512, 512), (200, 86, 82)).save(tmp_raw / "blaze.jpg", "JPEG", quality=92)
        Image.new("RGB", (512, 512), (224, 126, 120)).save(tmp_raw / "blaze_happy.jpg", "JPEG", quality=92)

        power_raw = Image.new("RGB", POWER_PORTRAIT_SIZE, (0, 168, 232))
        pd = ImageDraw.Draw(power_raw)
        pd.rectangle([139, 71, 629, 521], fill=(125, 207, 236))  # anti-aliased cyan/ivory fringe rim
        pd.rectangle([140, 72, 628, 520], fill=IVORY_RGB)
        pd.rectangle([158, 90, 610, 502], fill=(200, 86, 82))
        pd.rectangle([190, 120, 260, 190], fill=(72, 184, 126))  # emerald-mint prism (must stay opaque)
        pd.rectangle([280, 200, 488, 376], fill=(0, 0, 0))  # pure black test region to clamp
        power_raw.save(tmp_raw / "blaze_power.png", "PNG")

        process_portraits(raw_dir=tmp_raw, out_dir=tmp_out)
        avail_portraits, portrait_variants = write_ts_manifest(
            {},
            portraits_dir=tmp_out,
            manifest_path=tmp_manifest,
        )

        power_out_path = tmp_out / "blaze_power.webp"
        with Image.open(power_out_path) as pw_im:
            has_alpha_band = "A" in pw_im.getbands()
            pw_rgba = pw_im.convert("RGBA")
            power_w, power_h = pw_rgba.size
            corner_alphas = [
                pw_rgba.getpixel((0, 0))[3],
                pw_rgba.getpixel((power_w - 1, 0))[3],
                pw_rgba.getpixel((0, power_h - 1))[3],
                pw_rgba.getpixel((power_w - 1, power_h - 1))[3],
            ]
            center_alpha = pw_rgba.getpixel((power_w // 2, power_h // 2))[3]
            emerald_alpha = pw_rgba.getpixel((225, 155))[3]
            fringe_pixel = pw_rgba.getpixel((139, 100))
            fringe_stripped = fringe_pixel[3] < 32 or (fringe_pixel[2] - fringe_pixel[0]) <= 12
            pw_arr = np.asarray(pw_rgba, dtype=np.uint8)
            opaque_pixels = pw_arr[..., 3] > 0
            pure_black_opaque_count = int(
                np.sum(
                    opaque_pixels
                    & (pw_arr[..., 0] == 0)
                    & (pw_arr[..., 1] == 0)
                    & (pw_arr[..., 2] == 0)
                )
            )

        manifest_text = tmp_manifest.read_text(encoding="utf-8")
        manifest_preserves_base = (
            avail_portraits == ["blaze"]
            and portrait_variants == {"blaze": ["default", "happy", "power"]}
            and "AVAILABLE_CO_PORTRAITS" in manifest_text
            and "AVAILABLE_CO_PORTRAIT_VARIANTS" in manifest_text
        )

        power_rgba_chroma_clean = (
            has_alpha_band
            and (power_w, power_h) == POWER_PORTRAIT_SIZE
            and corner_alphas == [0, 0, 0, 0]
            and center_alpha == 255
            and emerald_alpha >= 200
            and fringe_stripped
            and pure_black_opaque_count == 0
        )

    result = {
        "ok": (
            ext_alpha < 15
            and hole_alpha < 25
            and body_alpha > 240
            and left_edge_lum > right_edge_lum
            and len(mask_hex) == 1024
            and power_rgba_chroma_clean
            and manifest_preserves_base
        ),
        "numpyImported": "numpy" in sys.modules,
        "extAlpha": ext_alpha,
        "holeAlpha": hole_alpha,
        "bodyAlpha": body_alpha,
        "leftEdgeLum": round(left_edge_lum, 2),
        "rightEdgeLum": round(right_edge_lum, 2),
        "mirrorLeftTopHighlightBrighterThanRight": left_edge_lum > right_edge_lum,
        "buildingSingleLayerCount": len(b_variants),
        "maskHexLength": len(mask_hex),
        "powerRgbaChromaClean": power_rgba_chroma_clean,
        "powerWidth": power_w,
        "powerHeight": power_h,
        "powerCornerAlphas": corner_alphas,
        "powerCenterAlpha": center_alpha,
        "powerPureBlackOpaqueCount": pure_black_opaque_count,
        "manifestPreservesBasePortraits": manifest_preserves_base,
        "portraitVariants": portrait_variants,
    }
    print(json.dumps(result))


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--self-test", action="store_true")
    parser.add_argument("--allow-missing-raw", action="store_true", default=True)
    parser.add_argument("--strict-raw", action="store_true")
    parser.add_argument("--contact-sheet", type=str, default=None)
    args = parser.parse_args()

    if args.self_test:
        run_self_test()
        return

    sheet = Path(args.contact_sheet) if args.contact_sheet else None
    run_build(allow_missing_raw=not args.strict_raw, contact_sheet_path=sheet)


if __name__ == "__main__":
    main()
