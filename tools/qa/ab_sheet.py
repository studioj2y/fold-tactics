#!/usr/bin/env python3
"""
Foldout Tactics — 27-Model Studio Turntable & A/B Contact Sheet Harness (P3.4)

Captures isolated showcases of all cardstock terrain props, faction units, and rail boss
cars across 3 studio angles (front-raking, top-orthographic, macro-grazing) — or all 6
BIOME_DESK_WASHES table mats — then stitches labeled studio contact sheets (and optional
Before/After A/B visual diff sheets) using Pillow + NumPy.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageDraw, ImageFont


REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_STAGING = REPO_ROOT / "artifacts" / "visual-qa" / "turntable"
DEFAULT_SHEET = REPO_ROOT / "artifacts" / "visual-qa" / "ab_sheet.png"
DEFAULT_COMPARE = REPO_ROOT / "artifacts" / "visual-qa" / "ab_compare.png"
DEFAULT_BIOME_SHEET = REPO_ROOT / "artifacts" / "visual-qa" / "biome_desk_sheet.png"

# Papercraft studio palette (strictly zero #000000)
BG_PAPER = (239, 228, 210)
CARD_BG = (244, 235, 221)
BORDER_KRAFT = (169, 132, 90)
INK_DARK = (58, 42, 30)
INK_SOFT = (107, 84, 68)
ACCENT_RED = (184, 52, 42)


def load_font(size: int) -> ImageFont.ImageFont:
    for candidate in (
        "C:/Windows/Fonts/consola.ttf",
        "C:/Windows/Fonts/arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf",
    ):
        p = Path(candidate)
        if p.exists():
            try:
                return ImageFont.truetype(str(p), size)
            except OSError:
                pass
    return ImageFont.load_default()


def run_capture(args: argparse.Namespace, staging_dir: Path, mode: str) -> None:
    driver = REPO_ROOT / "tools" / "qa" / "capture_turntable.mjs"
    cmd = [
        "node",
        str(driver),
        "--out",
        str(staging_dir),
        "--mode",
        mode,
        "--angles",
        args.angles,
        "--width",
        str(args.tile_width if mode == "models" else 640),
        "--height",
        str(args.tile_height if mode == "models" else 360),
    ]
    if args.url:
        cmd.extend(["--url", args.url])
    if args.filter:
        cmd.extend(["--filter", args.filter])
    if args.port:
        cmd.extend(["--port", str(args.port)])
    result = subprocess.run(cmd, cwd=str(REPO_ROOT), check=False)
    if result.returncode != 0:
        raise RuntimeError(f"Turntable capture failed with exit code {result.returncode}")


def stitch_model_sheet(manifest: dict[str, Any], staging_dir: Path, out_path: Path) -> None:
    entries: list[dict[str, Any]] = manifest.get("entries", [])
    if not entries:
        raise RuntimeError("No captured frames found in manifest.json")

    angles: list[str] = manifest.get("angles", ["front", "top", "macro"])
    tile_w = int(manifest.get("width", 360))
    tile_h = int(manifest.get("height", 270))

    # Group entries by (category, id) preserving capture order
    grouped: list[tuple[str, str, str, dict[str, str]]] = []
    index_map: dict[tuple[str, str], int] = {}
    for entry in entries:
        key = (entry["category"], entry["id"])
        if key not in index_map:
            index_map[key] = len(grouped)
            grouped.append((entry["category"], entry["id"], entry.get("faction", ""), {}))
        grouped[index_map[key]][3][entry["angle"]] = entry["file"]

    pad = 16
    label_h = 26
    header_h = 56
    cols = len(angles)
    rows = len(grouped)

    # Compact 2-column row layout when only 1 angle is requested
    if cols == 1:
        grid_cols = min(4, max(1, rows))
        grid_rows = (rows + grid_cols - 1) // grid_cols
        canvas_w = pad + grid_cols * (tile_w + pad)
        canvas_h = header_h + pad + grid_rows * (tile_h + label_h + pad)
    else:
        canvas_w = pad + cols * (tile_w + pad)
        canvas_h = header_h + pad + rows * (tile_h + label_h + pad)

    sheet = Image.new("RGB", (canvas_w, canvas_h), BG_PAPER)
    draw = ImageDraw.Draw(sheet)
    font_title = load_font(20)
    font_label = load_font(13)

    draw.rectangle([0, 0, canvas_w, header_h], fill=CARD_BG)
    draw.line([0, header_h - 1, canvas_w, header_h - 1], fill=BORDER_KRAFT, width=2)
    draw.text(
        (pad, 16),
        f"FOLDOUT TACTICS · STUDIO TURNTABLE SHEET ({rows} models × {cols} angles)",
        fill=INK_DARK,
        font=font_title,
    )

    for r_idx, (cat, model_id, faction, angle_files) in enumerate(grouped):
        if cols == 1:
            g_row = r_idx // grid_cols
            g_col = r_idx % grid_cols
            ang = angles[0]
            file_name = angle_files.get(ang)
            if not file_name:
                continue
            x0 = pad + g_col * (tile_w + pad)
            y0 = header_h + pad + g_row * (tile_h + label_h + pad)
            with Image.open(staging_dir / file_name) as tile_img:
                sheet.paste(tile_img.convert("RGB"), (x0, y0))
            draw.rectangle([x0 - 1, y0 - 1, x0 + tile_w, y0 + tile_h + label_h], outline=BORDER_KRAFT, width=1)
            draw.rectangle([x0, y0 + tile_h, x0 + tile_w - 1, y0 + tile_h + label_h - 1], fill=CARD_BG)
            draw.text(
                (x0 + 8, y0 + tile_h + 6),
                f"[{cat.upper()}] {model_id} · {faction} · {ang}",
                fill=INK_DARK,
                font=font_label,
            )
        else:
            y0 = header_h + pad + r_idx * (tile_h + label_h + pad)
            for c_idx, ang in enumerate(angles):
                file_name = angle_files.get(ang)
                if not file_name:
                    continue
                x0 = pad + c_idx * (tile_w + pad)
                with Image.open(staging_dir / file_name) as tile_img:
                    sheet.paste(tile_img.convert("RGB"), (x0, y0))
                draw.rectangle(
                    [x0 - 1, y0 - 1, x0 + tile_w, y0 + tile_h + label_h],
                    outline=BORDER_KRAFT,
                    width=1,
                )
                draw.rectangle([x0, y0 + tile_h, x0 + tile_w - 1, y0 + tile_h + label_h - 1], fill=CARD_BG)
                draw.text(
                    (x0 + 8, y0 + tile_h + 6),
                    f"[{cat.upper()}] {model_id} ({faction}) · {ang}",
                    fill=INK_DARK,
                    font=font_label,
                )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, optimize=True)
    print(f"Stitched turntable contact sheet -> {out_path} ({canvas_w}x{canvas_h})")


def stitch_biome_sheet(manifest: dict[str, Any], staging_dir: Path, out_path: Path) -> None:
    entries: list[dict[str, Any]] = manifest.get("entries", [])
    if not entries:
        raise RuntimeError("No biome frames found in manifest.json")

    tile_w = int(manifest.get("width", 640))
    tile_h = int(manifest.get("height", 360))
    cols = min(3, len(entries))
    rows = (len(entries) + cols - 1) // cols
    pad = 18
    label_h = 30
    header_h = 56
    canvas_w = pad + cols * (tile_w + pad)
    canvas_h = header_h + pad + rows * (tile_h + label_h + pad)

    sheet = Image.new("RGB", (canvas_w, canvas_h), BG_PAPER)
    draw = ImageDraw.Draw(sheet)
    font_title = load_font(20)
    font_label = load_font(15)

    draw.rectangle([0, 0, canvas_w, header_h], fill=CARD_BG)
    draw.line([0, header_h - 1, canvas_w, header_h - 1], fill=BORDER_KRAFT, width=2)
    draw.text(
        (pad, 16),
        f"FOLDOUT TACTICS · BIOME DESK WASHES GALLERY ({len(entries)} regions)",
        fill=INK_DARK,
        font=font_title,
    )

    for idx, entry in enumerate(entries):
        r = idx // cols
        c = idx % cols
        x0 = pad + c * (tile_w + pad)
        y0 = header_h + pad + r * (tile_h + label_h + pad)
        with Image.open(staging_dir / entry["file"]) as img:
            sheet.paste(img.convert("RGB"), (x0, y0))
        draw.rectangle([x0 - 1, y0 - 1, x0 + tile_w, y0 + tile_h + label_h], outline=BORDER_KRAFT, width=1)
        draw.rectangle([x0, y0 + tile_h, x0 + tile_w - 1, y0 + tile_h + label_h - 1], fill=CARD_BG)
        draw.text((x0 + 10, y0 + tile_h + 7), f"BIOME: {entry['id']}", fill=INK_DARK, font=font_label)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, optimize=True)
    print(f"Stitched biome desk gallery -> {out_path} ({canvas_w}x{canvas_h})")


def stitch_ab_comparison(
    manifest: dict[str, Any],
    before_dir: Path,
    after_dir: Path,
    out_path: Path,
) -> None:
    entries: list[dict[str, Any]] = manifest.get("entries", [])
    pairs: list[tuple[dict[str, Any], Path, Path]] = []
    for entry in entries:
        b_path = before_dir / entry["file"]
        a_path = after_dir / entry["file"]
        if b_path.exists() and a_path.exists():
            pairs.append((entry, b_path, a_path))

    if not pairs:
        raise RuntimeError(f"No matching PNG frames found between {before_dir} and {after_dir}")

    tile_w = int(manifest.get("width", 360))
    tile_h = int(manifest.get("height", 270))
    pad = 16
    label_h = 28
    header_h = 56
    canvas_w = pad + 2 * (tile_w + pad)
    canvas_h = header_h + pad + len(pairs) * (tile_h + label_h + pad)

    sheet = Image.new("RGB", (canvas_w, canvas_h), BG_PAPER)
    draw = ImageDraw.Draw(sheet)
    font_title = load_font(20)
    font_label = load_font(13)

    draw.rectangle([0, 0, canvas_w, header_h], fill=CARD_BG)
    draw.line([0, header_h - 1, canvas_w, header_h - 1], fill=BORDER_KRAFT, width=2)
    draw.text(
        (pad, 16),
        f"FOLDOUT TACTICS · A/B COMPARISON SHEET ({len(pairs)} pairs: BEFORE | AFTER)",
        fill=INK_DARK,
        font=font_title,
    )

    for idx, (entry, b_path, a_path) in enumerate(pairs):
        y0 = header_h + pad + idx * (tile_h + label_h + pad)
        with Image.open(b_path) as b_img, Image.open(a_path) as a_img:
            b_rgb = b_img.convert("RGB").resize((tile_w, tile_h))
            a_rgb = a_img.convert("RGB").resize((tile_w, tile_h))
            diff_pct = float(
                np.mean(np.abs(np.asarray(a_rgb, dtype=np.float32) - np.asarray(b_rgb, dtype=np.float32)))
                / 255.0
                * 100.0
            )
            x_before = pad
            x_after = pad + tile_w + pad
            sheet.paste(b_rgb, (x_before, y0))
            sheet.paste(a_rgb, (x_after, y0))
            for x0, tag in ((x_before, "BEFORE"), (x_after, f"AFTER (Δ={diff_pct:.2f}%)")):
                draw.rectangle(
                    [x0 - 1, y0 - 1, x0 + tile_w, y0 + tile_h + label_h],
                    outline=BORDER_KRAFT,
                    width=1,
                )
                draw.rectangle([x0, y0 + tile_h, x0 + tile_w - 1, y0 + tile_h + label_h - 1], fill=CARD_BG)
                draw.text(
                    (x0 + 8, y0 + tile_h + 7),
                    f"{tag} · {entry['id']} ({entry['angle']})",
                    fill=ACCENT_RED if tag.startswith("AFTER") and diff_pct >= 2.0 else INK_DARK,
                    font=font_label,
                )

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, optimize=True)
    print(f"Stitched A/B comparison sheet -> {out_path} ({canvas_w}x{canvas_h})")


def main() -> int:
    parser = argparse.ArgumentParser(description="Foldout Tactics turntable & A/B contact sheet generator")
    parser.add_argument("--url", default="", help="Existing Vite dev/preview URL (starts Vite automatically if omitted)")
    parser.add_argument("--staging", type=Path, default=DEFAULT_STAGING, help="Directory for raw captured PNGs")
    parser.add_argument("--out", type=Path, default=None, help="Output contact sheet PNG path")
    parser.add_argument("--angles", default="front,top,macro", help="Comma-separated studio angles: front,top,macro")
    parser.add_argument("--filter", default="", help="Optional comma-separated model or category filter")
    parser.add_argument("--tile-width", type=int, default=360, help="Per-tile viewport width")
    parser.add_argument("--tile-height", type=int, default=270, help="Per-tile viewport height")
    parser.add_argument("--port", type=int, default=4189, help="Temporary Vite port when --url is omitted")
    parser.add_argument("--biomes", action="store_true", help="Capture 6 BIOME_DESK_WASHES diorama gallery instead of turntable")
    parser.add_argument("--before", type=Path, default=None, help="Baseline capture dir for Before/After A/B comparison sheet")
    parser.add_argument("--skip-capture", action="store_true", help="Skip Playwright capture and stitch existing --staging manifest")
    args = parser.parse_args()

    mode = "biomes" if args.biomes else "models"
    staging_dir = args.staging if not args.biomes else (args.staging.parent / "biomes")

    if not args.skip_capture:
        run_capture(args, staging_dir, mode)

    manifest_path = staging_dir / "manifest.json"
    if not manifest_path.exists():
        print(f"ERROR: Missing manifest at {manifest_path}", file=sys.stderr)
        return 1
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))

    if args.biomes:
        out_path = args.out or DEFAULT_BIOME_SHEET
        stitch_biome_sheet(manifest, staging_dir, out_path)
    elif args.before:
        out_path = args.out or DEFAULT_COMPARE
        stitch_ab_comparison(manifest, args.before, staging_dir, out_path)
    else:
        out_path = args.out or DEFAULT_SHEET
        stitch_model_sheet(manifest, staging_dir, out_path)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
