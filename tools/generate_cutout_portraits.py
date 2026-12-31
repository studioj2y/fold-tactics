"""Generate clean transparent papercut die-cut sticker WebP portraits from public/assets/portraits/*.webp.

Every source portrait is a 512x512 die-cut sticker (character with sepia ink outline + bright ivory/white
die-cut paper border) placed on a warm kraft-paper background with a soft cast drop shadow.
This script:
1. Removes the kraft-paper background and dark brown cast-shadow fringe right up to the bright ivory border.
2. Strips detached floating debris and narrow frayed bridges via morphological opening + center-component selection.
3. Finishes every portrait with a crisp, uniform warm-ivory papercut border (#FAF5E8) and clean anti-aliased alpha.
"""

from __future__ import annotations

import os
import sys
from collections import deque
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "public" / "assets" / "portraits"
OUT_DIR = ROOT / "public" / "assets" / "portraits_cutout"


def flood_fill_mask(passable: np.ndarray, seeds: list[tuple[int, int]]) -> np.ndarray:
    h, w = passable.shape
    visited = np.zeros((h, w), dtype=np.bool_)
    q: deque[tuple[int, int]] = deque()
    for y, x in seeds:
        if 0 <= y < h and 0 <= x < w and passable[y, x] and not visited[y, x]:
            visited[y, x] = True
            q.append((y, x))
    while q:
        y, x = q.popleft()
        if y > 0 and passable[y - 1, x] and not visited[y - 1, x]:
            visited[y - 1, x] = True
            q.append((y - 1, x))
        if y + 1 < h and passable[y + 1, x] and not visited[y + 1, x]:
            visited[y + 1, x] = True
            q.append((y + 1, x))
        if x > 0 and passable[y, x - 1] and not visited[y, x - 1]:
            visited[y, x - 1] = True
            q.append((y, x - 1))
        if x + 1 < w and passable[y, x + 1] and not visited[y, x + 1]:
            visited[y, x + 1] = True
            q.append((y, x + 1))
    return visited


def largest_component_near_center(fg: np.ndarray) -> np.ndarray:
    h, w = fg.shape
    visited = np.zeros((h, w), dtype=np.bool_)
    best_pixels: list[tuple[int, int]] = []
    best_score = -1e12
    cy, cx = h * 0.52, w * 0.5

    for y in range(h):
        row = fg[y]
        vrow = visited[y]
        for x in range(w):
            if not row[x] or vrow[x]:
                continue
            q = deque([(y, x)])
            visited[y, x] = True
            comp: list[tuple[int, int]] = []
            dist_min = 1e9
            while q:
                py, px = q.popleft()
                comp.append((py, px))
                d = abs(py - cy) + abs(px - cx)
                if d < dist_min:
                    dist_min = d
                if py > 0 and fg[py - 1, px] and not visited[py - 1, px]:
                    visited[py - 1, px] = True
                    q.append((py - 1, px))
                if py + 1 < h and fg[py + 1, px] and not visited[py + 1, px]:
                    visited[py + 1, px] = True
                    q.append((py + 1, px))
                if px > 0 and fg[py, px - 1] and not visited[py, px - 1]:
                    visited[py, px - 1] = True
                    q.append((py, px - 1))
                if px + 1 < w and fg[py, px + 1] and not visited[py, px + 1]:
                    visited[py, px + 1] = True
                    q.append((py, px + 1))
            score = len(comp) - dist_min * 80.0
            if score > best_score:
                best_score = score
                best_pixels = comp

    out = np.zeros((h, w), dtype=np.bool_)
    for py, px in best_pixels:
        out[py, px] = True
    return out


def morph_erode(mask: np.ndarray, size: int = 3) -> np.ndarray:
    im = Image.fromarray((mask.astype(np.uint8) * 255), mode="L").filter(ImageFilter.MinFilter(size))
    return np.asarray(im, dtype=np.uint8) > 128


def morph_dilate(mask: np.ndarray, size: int = 3) -> np.ndarray:
    im = Image.fromarray((mask.astype(np.uint8) * 255), mode="L").filter(ImageFilter.MaxFilter(size))
    return np.asarray(im, dtype=np.uint8) > 128


def cutout_portrait(src_path: Path) -> Image.Image:
    im = Image.open(src_path).convert("RGB")
    arr = np.asarray(im, dtype=np.float32)
    h, w, _ = arr.shape

    border_pixels = np.concatenate(
        [
            arr[:16, :, :].reshape(-1, 3),
            arr[-16:, :, :].reshape(-1, 3),
            arr[:, :16, :].reshape(-1, 3),
            arr[:, -16:, :].reshape(-1, 3),
        ],
        axis=0,
    )
    bg_med = np.median(border_pixels, axis=0)
    bg_luma = float(0.299 * bg_med[0] + 0.587 * bg_med[1] + 0.114 * bg_med[2])

    r = arr[:, :, 0]
    g = arr[:, :, 1]
    b = arr[:, :, 2]
    luma = 0.299 * r + 0.587 * g + 0.114 * b
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    chroma = max_c - min_c
    dist_bg = np.linalg.norm(arr - bg_med[None, None, :], axis=2)

    # Crisp ivory/white die-cut sticker border wall
    is_white_sticker = (r >= 224) & (g >= 218) & (b >= 202) & (chroma <= 36)

    # Kraft paper + warm tan/brown cast shadow right outside the white sticker border.
    # Cast shadow under sticker drops down to luma ~28, so allow dark warm browns outside the white wall.
    is_kraft_or_cast_shadow = (
        (dist_bg <= 64.0)
        | (
            (luma <= bg_luma + 16.0)
            & (r >= g - 4.0)
            & (g >= b - 4.0)
            & ((r - b) >= 6.0)
            & (chroma <= 98.0)
        )
        | (
            # Soft neutral-warm shadow gradient touching the sticker edge
            (luma <= bg_luma + 4.0)
            & (luma >= 22.0)
            & (chroma <= 42.0)
        )
    )
    passable = is_kraft_or_cast_shadow & (~is_white_sticker)

    seeds = (
        [(0, x) for x in range(w)]
        + [(h - 1, x) for x in range(w) if dist_bg[h - 1, x] <= 38.0]
        + [(y, 0) for y in range(h)]
        + [(y, w - 1) for y in range(h)]
    )
    exterior = flood_fill_mask(passable, seeds)
    fg = ~exterior

    # Fill interior holes first, then morphologically open (5px) to break thin bridges/stray leaf specks
    outer_bg0 = flood_fill_mask(~fg, seeds)
    solid0 = ~outer_bg0

    # Guard against floodfill breaching an open bottom border into dark clothing (e.g. cinder_serious / seven_happy)
    if float(solid0.mean()) < 0.28:
        strict_passable = (dist_bg <= 44.0) & (~is_white_sticker)
        strict_seeds = (
            [(0, x) for x in range(w) if strict_passable[0, x]]
            + [(y, 0) for y in range(h) if strict_passable[y, 0]]
            + [(y, w - 1) for y in range(h) if strict_passable[y, w - 1]]
            + [(h - 1, x) for x in range(w) if dist_bg[h - 1, x] <= 26.0]
        )
        exterior = flood_fill_mask(strict_passable, strict_seeds)
        fg = ~exterior
        outer_bg0 = flood_fill_mask(~fg, strict_seeds)
        solid0 = ~outer_bg0
        seeds = strict_seeds

    # Strip any remaining warm-brown cast shadow pixels clinging to the outer rim (up to 7px deep)
    # stopping strictly at bright ivory sticker pixels (luma >= 215 & chroma <= 38) or saturated character colors.
    rim_shadow_candidate = (~is_white_sticker) & (
        (dist_bg <= 78.0)
        | ((luma < 195.0) & (chroma <= 72.0) & (r >= b - 6.0))
    )
    peeled = solid0.copy()
    for _ in range(7):
        inner = morph_erode(peeled, 3)
        boundary = peeled & (~inner)
        to_remove = boundary & rim_shadow_candidate
        if not np.any(to_remove):
            break
        peeled[to_remove] = False

    # Morphological opening (5px) breaks thin stray wisps/fragments, then keep the single main character body
    opened = morph_dilate(morph_erode(peeled, 5), 5)
    # Recover tight sharp white-border corners inside peeled that belong to the main component
    main_opened = largest_component_near_center(opened)
    main_zone = morph_dilate(main_opened, 7)
    main_fg = largest_component_near_center(peeled & main_zone)

    # Re-fill interior holes cleanly
    outer_bg = flood_fill_mask(~main_fg, seeds)
    solid_fg = ~outer_bg

    # Smooth outer silhouette & guarantee uniform crisp warm-ivory papercut edge on all sides
    # (gives any non-white protruding smoke/flame edges a clean matching ivory die-cut margin too!)
    clean_core = morph_erode(solid_fg, 3)
    # Dilate 3px around non-white boundary pixels to guarantee every edge terminates in crisp warm ivory
    white_margin_ring = morph_dilate(clean_core, 5) & (~clean_core)
    final_mask = clean_core | (solid_fg & is_white_sticker) | white_margin_ring

    # Soft anti-aliased alpha edge
    alpha_img = Image.fromarray((final_mask.astype(np.uint8) * 255), mode="L").filter(
        ImageFilter.GaussianBlur(radius=0.75)
    )
    alpha_arr = np.asarray(alpha_img, dtype=np.float32)
    alpha_arr = np.clip((alpha_arr - 24.0) * (255.0 / 206.0), 0, 255).astype(np.uint8)

    # Paint the clean outer papercut rim and any semi-transparent AA fringe in pure warm ivory (#FAF5E8)
    rgb_out = arr.copy()
    ivory = np.array([250.0, 245.0, 232.0], dtype=np.float32)
    # Outer newly-added margin pixels outside original bright white become crisp warm ivory
    paint_ivory = (white_margin_ring & (~is_white_sticker)) | (
        (alpha_arr > 0) & (alpha_arr < 245)
    )
    rgb_out[paint_ivory] = ivory

    # Also brighten any remaining slight shadow tint within 2px of outer alpha boundary
    near_edge = final_mask & (~morph_erode(final_mask, 5)) & (~is_white_sticker) & (luma < 210)
    rgb_out[near_edge] = ivory

    rgba = np.dstack([rgb_out.astype(np.uint8), alpha_arr])
    out_im = Image.fromarray(rgba, mode="RGBA")

    bbox = out_im.getbbox()
    if bbox:
        pad = 6
        x0 = max(0, bbox[0] - pad)
        y0 = max(0, bbox[1] - pad)
        x1 = min(w, bbox[2] + pad)
        y1 = min(h, bbox[3] + pad)
        out_im = out_im.crop((x0, y0, x1, y1))
    return out_im


def make_qa_sheet(sample_names: list[str], out_sheet: Path) -> None:
    cols = 3
    rows = (len(sample_names) + cols - 1) // cols
    cell = 340
    sheet = Image.new("RGBA", (cols * cell, rows * cell), (36, 42, 48, 255))
    arr = np.asarray(sheet).copy()
    yy, xx = np.indices((rows * cell, cols * cell))
    checker = ((xx // 20) + (yy // 20)) % 2 == 0
    arr[checker] = [48, 56, 66, 255]
    sheet = Image.fromarray(arr, mode="RGBA")

    for idx, name in enumerate(sample_names):
        p = OUT_DIR / name
        if not p.exists():
            continue
        im = Image.open(p).convert("RGBA")
        im.thumbnail((cell - 28, cell - 28), Image.Resampling.LANCZOS)
        r = idx // cols
        c = idx % cols
        ox = c * cell + (cell - im.width) // 2
        oy = r * cell + (cell - im.height) // 2
        sheet.alpha_composite(im, (ox, oy))
    out_sheet.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_sheet)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    files = sorted(SRC_DIR.glob("*.webp"))
    if not files:
        print("No source portraits found", file=sys.stderr)
        return 1
    for i, src in enumerate(files, 1):
        out_im = cutout_portrait(src)
        out_path = OUT_DIR / src.name
        out_im.save(out_path, format="WEBP", quality=92, method=4)
        if i % 15 == 0 or i == len(files):
            print(f"Processed {i}/{len(files)} portraits")

    qa_path = Path(
        os.environ.get(
            "CUTOUT_QA_OUT",
            str(ROOT / "test-results" / "cutout_portraits_qa.png"),
        )
    )
    make_qa_sheet(
        ["ariel.webp", "blaze.webp", "cinder.webp", "dolly.webp", "robin.webp", "zero.webp"],
        qa_path,
    )
    print(f"Saved QA sheet: {qa_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
