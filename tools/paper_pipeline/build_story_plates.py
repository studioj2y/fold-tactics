"""Build standardized 1280x720 warm-ink story & briefing WebP plates.

Processes:
  assets/prologue_raw/*.{jpg,jpeg,png} -> public/assets/prologue/<stem>.webp
  assets/briefing_raw/*.{jpg,jpeg,png} -> public/assets/briefing/<stem>.webp

Every output is:
  - Resized/center-cropped to exact (1280, 720) via ImageOps.fit (LANCZOS)
  - Converted to RGB (no alpha channel)
  - Clamped to warm sepia ink floor (28, 20, 16) with deterministic cotton grain
    (seed=42, amplitude <= 2, clamped >= (26, 18, 14)) so pure #000000 pixel
    count is strictly 0
  - Saved as WebP (quality=90, method=6)
"""

from __future__ import annotations

import argparse
from pathlib import Path
import sys
import tempfile

import numpy as np
from PIL import Image, ImageOps

ROOT = Path(__file__).resolve().parents[2]
PROLOGUE_RAW_DIR = ROOT / "assets" / "prologue_raw"
PROLOGUE_OUT_DIR = ROOT / "public" / "assets" / "prologue"
BRIEFING_RAW_DIR = ROOT / "assets" / "briefing_raw"
BRIEFING_OUT_DIR = ROOT / "public" / "assets" / "briefing"

TARGET_SIZE = (1280, 720)
RAW_EXTENSIONS = {".jpg", ".jpeg", ".png"}
CREAM_BG = (244, 235, 221)
SEPIA_INK_FLOOR = np.array([28, 20, 16], dtype=np.int16)
MIN_VALID_FLOOR = np.array([26, 18, 14], dtype=np.int16)
GRAIN_SEED = 42
WEBP_QUALITY = 90
WEBP_METHOD = 6


def _to_rgb(img: Image.Image) -> Image.Image:
    if img.mode in ("RGBA", "LA") or "transparency" in img.info:
        rgba = img.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (*CREAM_BG, 255))
        return Image.alpha_composite(bg, rgba).convert("RGB")
    if img.mode != "RGB":
        return img.convert("RGB")
    return img


def process_plate_image(img: Image.Image, *, seed: int = GRAIN_SEED) -> Image.Image:
    """Fit image to 1280x720 RGB, enforce warm sepia ink floor, and add cotton grain."""
    rgb = _to_rgb(img)
    fitted = ImageOps.fit(
        rgb,
        TARGET_SIZE,
        method=Image.Resampling.LANCZOS,
        centering=(0.5, 0.5),
    )

    arr = np.asarray(fitted, dtype=np.int16)
    arr = np.maximum(arr, SEPIA_INK_FLOOR)

    rng = np.random.default_rng(seed)
    grain = rng.integers(-2, 3, size=(TARGET_SIZE[1], TARGET_SIZE[0], 1), dtype=np.int16)
    arr = np.clip(arr + grain, MIN_VALID_FLOOR, 255).astype(np.uint8)
    return Image.fromarray(arr, mode="RGB")


def process_plate_file(src_path: Path, dst_path: Path, *, seed: int = GRAIN_SEED) -> Path:
    """Process one raw image file and save standardized 1280x720 RGB WebP."""
    with Image.open(src_path) as raw:
        out = process_plate_image(raw, seed=seed)
    dst_path.parent.mkdir(parents=True, exist_ok=True)
    out.save(dst_path, format="WEBP", quality=WEBP_QUALITY, method=WEBP_METHOD)
    return dst_path


def inspect_webp_plate(webp_path: Path) -> tuple[bool, dict[str, object]]:
    """Inspect a saved WebP plate for exact 1280x720 RGB & zero #000000 pixels."""
    with Image.open(webp_path) as img:
        size = img.size
        mode = img.mode
        arr = np.asarray(img)

    pure_black = int(
        np.sum((arr[:, :, 0] == 0) & (arr[:, :, 1] == 0) & (arr[:, :, 2] == 0))
    )
    min_rgb = (
        int(arr[:, :, 0].min()),
        int(arr[:, :, 1].min()),
        int(arr[:, :, 2].min()),
    )
    ok = size == TARGET_SIZE and mode == "RGB" and pure_black == 0
    return ok, {
        "size": size,
        "mode": mode,
        "pure_black": pure_black,
        "min_rgb": min_rgb,
    }


def _iter_raw_files(raw_dir: Path) -> list[Path]:
    if not raw_dir.exists():
        return []
    return sorted(
        p for p in raw_dir.iterdir()
        if p.is_file() and p.suffix.lower() in RAW_EXTENSIONS
    )


def build_all() -> int:
    pairs = [
        (PROLOGUE_RAW_DIR, PROLOGUE_OUT_DIR),
        (BRIEFING_RAW_DIR, BRIEFING_OUT_DIR),
    ]
    built: list[Path] = []
    for raw_dir, out_dir in pairs:
        for src in _iter_raw_files(raw_dir):
            dst = out_dir / f"{src.stem}.webp"
            process_plate_file(src, dst)
            ok, info = inspect_webp_plate(dst)
            print(
                f"[build] {src.relative_to(ROOT)} -> {dst.relative_to(ROOT)} "
                f"size={info['size']} mode={info['mode']} "
                f"pure_black={info['pure_black']} min_rgb={info['min_rgb']}"
            )
            if not ok:
                print(f"[ERROR] Verification failed for {dst}", file=sys.stderr)
                return 1
            built.append(dst)

    print(f"[build] Built and verified {len(built)} story/briefing plate(s).")
    return 0


def verify_existing() -> int:
    dirs = [PROLOGUE_OUT_DIR, BRIEFING_OUT_DIR]
    checked = 0
    failures = 0
    for out_dir in dirs:
        if not out_dir.exists():
            continue
        for webp_path in sorted(out_dir.glob("*.webp")):
            checked += 1
            ok, info = inspect_webp_plate(webp_path)
            status = "PASS" if ok else "FAIL"
            rel = webp_path.relative_to(ROOT)
            print(
                f"[verify:{status}] {rel} size={info['size']} mode={info['mode']} "
                f"pure_black={info['pure_black']} min_rgb={info['min_rgb']}"
            )
            if not ok:
                failures += 1

    print(f"[verify] Checked {checked} plate(s), failures={failures}.")
    return 1 if failures > 0 else 0


def run_self_test() -> int:
    with tempfile.TemporaryDirectory(prefix="story_plates_test_") as tmp:
        tmp_dir = Path(tmp)
        raw_path = tmp_dir / "synthetic_black.png"
        out_path = tmp_dir / "synthetic_black.webp"

        # 1600x900 pure #000000 input to stress sepia floor + grain + WebP quantization
        black_img = Image.new("RGB", (1600, 900), (0, 0, 0))
        black_img.save(raw_path, format="PNG")

        process_plate_file(raw_path, out_path)
        ok, info = inspect_webp_plate(out_path)
        print(
            f"[self-test] 1600x900 #000000 -> {info['size']} {info['mode']} "
            f"pure_black={info['pure_black']} min_rgb={info['min_rgb']}"
        )
        if not ok:
            print("[self-test] FAIL: synthetic plate failed checks", file=sys.stderr)
            return 1

        # Also verify determinism of seed=42
        out_path_2 = tmp_dir / "synthetic_black_2.webp"
        process_plate_file(raw_path, out_path_2)
        if out_path.read_bytes() != out_path_2.read_bytes():
            print("[self-test] FAIL: output is not deterministic for seed=42", file=sys.stderr)
            return 1

    print("[self-test] PASS: 1280x720 RGB WebP, 0 #000000 pixels, deterministic grain.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Build or verify 1280x720 warm-ink story & briefing WebP plates."
    )
    mode_group = parser.add_mutually_exclusive_group()
    mode_group.add_argument(
        "--verify-only",
        action="store_true",
        help="Verify existing WebP plates in public/assets/prologue and public/assets/briefing.",
    )
    mode_group.add_argument(
        "--self-test",
        action="store_true",
        help="Run synthetic 1600x900 #000000 plate test in a temporary directory.",
    )
    args = parser.parse_args(argv)

    if args.self_test:
        return run_self_test()
    if args.verify_only:
        return verify_existing()
    return build_all()


if __name__ == "__main__":
    raise SystemExit(main())
