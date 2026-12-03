"""Optimize runtime audio and image assets under public/assets/.

Reuses FFmpeg discovery and LAME MP3 quality compression patterns from
CloudMusicConverter and WebP conversion patterns from cinebox, while adding
RGBA 256-color palette quantization for crisp 2D paper cutouts.
Never touches source art under assets/paper_raw/ or assets/portraits_raw/.
"""

from __future__ import annotations

import argparse
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
PUBLIC_ASSETS = ROOT / "public" / "assets"
AUDIO_DIR = PUBLIC_ASSETS / "audio"
PORTRAITS_DIR = PUBLIC_ASSETS / "portraits"
PAPER_DIRS = [
    PUBLIC_ASSETS / "paper" / "units",
    PUBLIC_ASSETS / "paper" / "terrain",
    PUBLIC_ASSETS / "paper" / "desk",
]

KNOWN_FFMPEG_PATHS = [
    r"C:\Tools\Portable\ffmpeg-2021-05-12-git-175f675f7b-essentials_build\bin\ffmpeg.exe",
    r"C:\ffmpeg\bin\ffmpeg.exe",
    r"C:\Program Files\ffmpeg\bin\ffmpeg.exe",
    r"C:\Tools\ffmpeg\bin\ffmpeg.exe",
    r"D:\ffmpeg\bin\ffmpeg.exe",
]


def find_ffmpeg() -> str | None:
    """Locate ffmpeg executable via env override, PATH, or known portable locations."""
    for env_key in ("FOLD_FFMPEG_PATH", "FFMPEG_PATH"):
        env_val = os.environ.get(env_key, "").strip()
        if env_val and Path(env_val).is_file():
            return env_val
    which_path = shutil.which("ffmpeg")
    if which_path:
        return which_path
    for candidate in KNOWN_FFMPEG_PATHS:
        if Path(candidate).is_file():
            return candidate
    portable_root = Path(r"C:\Tools\Portable")
    if portable_root.is_dir():
        for found in sorted(portable_root.glob("ffmpeg*/bin/ffmpeg.exe")):
            if found.is_file():
                return str(found)
    return None


def probe_mp3_info(ffmpeg: str, mp3_path: Path) -> tuple[bool, int | None]:
    """Return (has_video_stream, total_bitrate_kbps) from `ffmpeg -i` stderr."""
    proc = subprocess.run(
        [ffmpeg, "-i", str(mp3_path)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        check=False,
    )
    stderr = proc.stderr or ""
    has_video = bool(re.search(r"Stream\s+#\d+:\d+.*:\s*Video:", stderr))
    bitrate_match = re.search(r"bitrate:\s*(\d+)\s*kb/s", stderr)
    bitrate_kbps = int(bitrate_match.group(1)) if bitrate_match else None
    return has_video, bitrate_kbps


def optimize_audio(
    ffmpeg: str | None,
    mp3_qscale: int = 8,
    force: bool = False,
    dry_run: bool = False,
) -> tuple[int, int, int]:
    """Strip attached album art and transcode MP3s via libmp3lame VBR."""
    mp3_files = sorted(AUDIO_DIR.glob("*.mp3")) if AUDIO_DIR.is_dir() else []
    if not mp3_files:
        return 0, 0, 0
    if not ffmpeg:
        print("[audio] skipped: ffmpeg executable not found", file=sys.stderr)
        total = sum(p.stat().st_size for p in mp3_files)
        return 0, total, total

    updated = 0
    before_total = 0
    after_total = 0
    for mp3_path in mp3_files:
        orig_size = mp3_path.stat().st_size
        before_total += orig_size
        has_video, bitrate = probe_mp3_info(ffmpeg, mp3_path)
        if not force and not has_video and bitrate is not None and bitrate <= 105:
            after_total += orig_size
            print(f"[audio] skip {mp3_path.name}: already slim ({orig_size / 1024:.1f} KB, {bitrate} kb/s)")
            continue

        fd, tmp_name = tempfile.mkstemp(prefix=".opt_", suffix=".mp3", dir=str(mp3_path.parent))
        os.close(fd)
        tmp_path = Path(tmp_name)
        try:
            cmd = [
                ffmpeg,
                "-y",
                "-i",
                str(mp3_path),
                "-vn",
                "-map",
                "0:a:0",
                "-map_metadata",
                "-1",
                "-ar",
                "44100",
                "-ac",
                "2",
                "-c:a",
                "libmp3lame",
                "-q:a",
                str(mp3_qscale),
                str(tmp_path),
            ]
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                check=False,
            )
            if proc.returncode != 0 or not tmp_path.is_file():
                print(f"[audio] failed {mp3_path.name}: {proc.stderr[-300:]}", file=sys.stderr)
                after_total += orig_size
                continue
            new_size = tmp_path.stat().st_size
            if new_size <= 4096 or new_size >= orig_size:
                after_total += orig_size
                print(f"[audio] keep {mp3_path.name}: {orig_size / 1024:.1f} KB (encoded {new_size / 1024:.1f} KB)")
                continue
            if not dry_run:
                os.replace(tmp_path, mp3_path)
            updated += 1
            after_total += new_size
            pct = (1.0 - new_size / orig_size) * 100.0
            print(
                f"[audio] {mp3_path.name}: {orig_size / 1024:.1f} KB -> "
                f"{new_size / 1024:.1f} KB (-{pct:.1f}%)"
            )
        finally:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)
    return updated, before_total, after_total


def optimize_portraits(
    quality: int = 85,
    method: int = 6,
    force: bool = False,
    dry_run: bool = False,
) -> tuple[int, int, int]:
    """Convert opaque CO portraits from PNG to WebP and remove redundant PNGs."""
    if not PORTRAITS_DIR.is_dir():
        return 0, 0, 0
    png_files = sorted(PORTRAITS_DIR.glob("*.png"))
    webp_existing = sorted(PORTRAITS_DIR.glob("*.webp"))
    converted = 0
    before_total = 0
    after_total = 0

    for png_path in png_files:
        orig_size = png_path.stat().st_size
        before_total += orig_size
        webp_path = png_path.with_suffix(".webp")
        fd, tmp_name = tempfile.mkstemp(prefix=".opt_", suffix=".webp", dir=str(PORTRAITS_DIR))
        os.close(fd)
        tmp_path = Path(tmp_name)
        try:
            with Image.open(png_path) as im:
                rgb = im.convert("RGB")
                rgb.save(tmp_path, "WEBP", quality=quality, method=method)
            new_size = tmp_path.stat().st_size
            if new_size <= 0 or new_size >= orig_size:
                after_total += orig_size
                continue
            if not dry_run:
                os.replace(tmp_path, webp_path)
                png_path.unlink()
            converted += 1
            after_total += new_size
            pct = (1.0 - new_size / orig_size) * 100.0
            print(
                f"[portraits] {png_path.name} -> {webp_path.name}: "
                f"{orig_size / 1024:.1f} KB -> {new_size / 1024:.1f} KB (-{pct:.1f}%)"
            )
        finally:
            if tmp_path.exists():
                tmp_path.unlink(missing_ok=True)

    # Account for portraits already converted on prior runs.
    seen_stems = {p.stem for p in png_files}
    for webp_path in webp_existing:
        if webp_path.stem in seen_stems:
            continue
        cur_size = webp_path.stat().st_size
        before_total += cur_size
        after_total += cur_size
        if force:
            with Image.open(webp_path) as im:
                fd, tmp_name = tempfile.mkstemp(prefix=".opt_", suffix=".webp", dir=str(PORTRAITS_DIR))
                os.close(fd)
                tmp_path = Path(tmp_name)
                try:
                    im.convert("RGB").save(tmp_path, "WEBP", quality=quality, method=method)
                    new_size = tmp_path.stat().st_size
                    if 0 < new_size < cur_size and not dry_run:
                        os.replace(tmp_path, webp_path)
                        after_total += new_size - cur_size
                        converted += 1
                finally:
                    if tmp_path.exists():
                        tmp_path.unlink(missing_ok=True)
    return converted, before_total, after_total


def quantize_png_bytes(src_path: Path, tmp_path: Path) -> bool:
    """Quantize an RGBA PNG to 256-color palette cleanly without altering dimensions."""
    with Image.open(src_path) as im:
        if im.mode == "P":
            im.save(tmp_path, "PNG", optimize=True, compress_level=9)
            return True
        rgba = im.convert("RGBA")
        quantized = rgba.quantize(
            colors=256,
            method=Image.Quantize.FASTOCTREE,
            dither=Image.Dither.NONE,
        )
        quantized.save(tmp_path, "PNG", optimize=True, compress_level=9)
    return True


def optimize_paper_pngs(
    dirs: list[Path],
    force: bool = False,
    dry_run: bool = False,
) -> tuple[int, int, int]:
    """Compress 2D paper cutouts via 256-color RGBA quantization when strictly smaller."""
    updated = 0
    before_total = 0
    after_total = 0
    for target_dir in dirs:
        if not target_dir.is_dir():
            continue
        dir_before = 0
        dir_after = 0
        dir_updated = 0
        for png_path in sorted(target_dir.glob("*.png")):
            orig_size = png_path.stat().st_size
            dir_before += orig_size
            if not force:
                with Image.open(png_path) as probe:
                    if probe.mode == "P":
                        dir_after += orig_size
                        continue
            fd, tmp_name = tempfile.mkstemp(prefix=".opt_", suffix=".png", dir=str(target_dir))
            os.close(fd)
            tmp_path = Path(tmp_name)
            try:
                quantize_png_bytes(png_path, tmp_path)
                new_size = tmp_path.stat().st_size
                if new_size <= 0 or new_size >= int(orig_size * 0.96):
                    dir_after += orig_size
                    continue
                if not dry_run:
                    os.replace(tmp_path, png_path)
                dir_updated += 1
                dir_after += new_size
            finally:
                if tmp_path.exists():
                    tmp_path.unlink(missing_ok=True)
        before_total += dir_before
        after_total += dir_after
        updated += dir_updated
        if dir_before > 0:
            pct = (1.0 - dir_after / dir_before) * 100.0
            rel = target_dir.relative_to(ROOT).as_posix()
            print(
                f"[paper] {rel}: {dir_updated} files updated, "
                f"{dir_before / 1024:.1f} KB -> {dir_after / 1024:.1f} KB (-{pct:.1f}%)"
            )
    return updated, before_total, after_total


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Optimize public/assets/ audio and image sizes.")
    parser.add_argument("--dry-run", action="store_true", help="Measure savings without modifying files.")
    parser.add_argument("--force", action="store_true", help="Re-evaluate already optimized files.")
    parser.add_argument("--mp3-qscale", type=int, default=8, help="LAME VBR quality (-q:a, default: 8).")
    parser.add_argument("--webp-quality", type=int, default=85, help="Portrait WebP quality (default: 85).")
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    ffmpeg = find_ffmpeg()
    print(f"[optimize] root={ROOT}")
    print(f"[optimize] ffmpeg={ffmpeg or 'NOT FOUND'}")

    aud_n, aud_before, aud_after = optimize_audio(
        ffmpeg,
        mp3_qscale=args.mp3_qscale,
        force=args.force,
        dry_run=args.dry_run,
    )
    por_n, por_before, por_after = optimize_portraits(
        quality=args.webp_quality,
        force=args.force,
        dry_run=args.dry_run,
    )
    pap_n, pap_before, pap_after = optimize_paper_pngs(
        PAPER_DIRS,
        force=args.force,
        dry_run=args.dry_run,
    )

    grand_before = aud_before + por_before + pap_before
    grand_after = aud_after + por_after + pap_after
    saved_kb = (grand_before - grand_after) / 1024.0
    saved_pct = ((1.0 - grand_after / grand_before) * 100.0) if grand_before > 0 else 0.0
    print(
        f"[summary] updated={aud_n} audio, {por_n} portraits, {pap_n} paper PNGs | "
        f"total {grand_before / 1024:.1f} KB -> {grand_after / 1024:.1f} KB "
        f"(-{saved_kb:.1f} KB / -{saved_pct:.1f}%)"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
