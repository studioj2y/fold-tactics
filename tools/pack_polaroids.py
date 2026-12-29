"""Pack all 11 campaign Polaroid illustrations into public/assets/polaroids/<mapId>.webp (768x576)
and generate a 4x3 Visual QA contact sheet.
"""

from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ARTIFACT_DIR = Path(
    r"C:\Users\hasee\.gemini\antigravity\brain\536a43e6-8891-463f-bd1c-c0a96a0aa17e"
)
OUT_DIR = ROOT / "public" / "assets" / "polaroids"
TARGET_SIZE = (768, 576)  # 4:3 crisp Polaroid illustration

ARTIFACT_SOURCES: dict[str, str] = {
    "prologue_0_1": "prologue_0_1_1798532330910.jpg",
    "prologue_0_2": "prologue_0_2_1798532248824.jpg",
    "prologue_0_3": "prologue_0_3_1798532215742.jpg",
    "campaign_1_1": "campaign_1_1_1798532215469.jpg",
    "campaign_1_2": "campaign_1_2_1798532215369.jpg",
    "campaign_1_3": "campaign_1_3_1798532217460.jpg",
    "campaign_1_4": "campaign_1_4_1798532249443.jpg",
    "campaign_2_2": "campaign_2_2_1798532259511.jpg",
    "campaign_2_3": "campaign_2_3_1798532315831.jpg",
    "campaign_2_4": "campaign_2_4_v2_1798532327798.jpg",
}


def fit_cover(im: Image.Image, size: tuple[int, int]) -> Image.Image:
    tw, th = size
    sw, sh = im.size
    src_ratio = sw / sh
    dst_ratio = tw / th
    if src_ratio > dst_ratio:
        new_w = int(round(sh * dst_ratio))
        left = (sw - new_w) // 2
        im = im.crop((left, 0, left + new_w, sh))
    else:
        new_h = int(round(sw / dst_ratio))
        top = (sh - new_h) // 2
        im = im.crop((0, top, sw, top + new_h))
    return im.resize((tw, th), Image.Resampling.LANCZOS)


def compose_campaign_2_1() -> Image.Image:
    """Use the cohesive Nano Banana Azure Skies panorama painting graded to dramatic twilight for 2-1 Pylon Clash."""
    tw, th = TARGET_SIZE
    bg_path = ARTIFACT_DIR / "faction_azure_panorama_1796606344983.jpg"
    if not bg_path.exists():
        bg_path = ROOT / "public" / "assets" / "interludes" / "azure_tower.webp"
    bg = fit_cover(Image.open(bg_path).convert("RGB"), TARGET_SIZE).convert("RGBA")

    # Subtle golden-indigo twilight atmospheric grade matching Act II Pylon Clash
    arr = np.asarray(bg, dtype=np.float32)
    yy = np.linspace(0.0, 1.0, th)[:, None]
    tint = np.zeros_like(arr[:, :, :3])
    tint[:, :, 0] = 232 * yy + 158 * (1.0 - yy)
    tint[:, :, 1] = 186 * yy + 172 * (1.0 - yy)
    tint[:, :, 2] = 152 * yy + 224 * (1.0 - yy)
    arr[:, :, :3] = np.clip(arr[:, :, :3] * 0.86 + tint * 0.14, 0, 255)
    bg = Image.fromarray(arr.astype(np.uint8), mode="RGBA")

    # Subtle distant teal Old Silicon relay glow beacons on the horizon ridge (blended softly into the painting)
    glow = Image.new("RGBA", TARGET_SIZE, (0, 0, 0, 0))
    draw = ImageDraw.Draw(glow)
    for cx, cy, rad in [(255, 250, 22), (392, 232, 28), (528, 254, 22)]:
        draw.ellipse((cx - rad, cy - rad, cx + rad, cy + rad), fill=(120, 236, 228, 56))
        draw.ellipse((cx - rad // 2, cy - rad // 2, cx + rad // 2, cy + rad // 2), fill=(195, 250, 245, 92))
    glow = glow.filter(ImageFilter.GaussianBlur(7))
    bg = Image.alpha_composite(bg, glow)
    return ImageEnhance.Contrast(bg.convert("RGB")).enhance(1.04)


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    ordered_ids = [
        "prologue_0_1",
        "prologue_0_2",
        "prologue_0_3",
        "campaign_1_1",
        "campaign_1_2",
        "campaign_1_3",
        "campaign_1_4",
        "campaign_2_1",
        "campaign_2_2",
        "campaign_2_3",
        "campaign_2_4",
    ]

    for map_id, fname in ARTIFACT_SOURCES.items():
        src = ARTIFACT_DIR / fname
        if not src.exists():
            raise FileNotFoundError(f"Missing artifact {src}")
        im = fit_cover(Image.open(src).convert("RGB"), TARGET_SIZE)
        im.save(OUT_DIR / f"{map_id}.webp", format="WEBP", quality=88, method=5)
        print(f"Packed {map_id}.webp")

    c21 = compose_campaign_2_1()
    c21.save(OUT_DIR / "campaign_2_1.webp", format="WEBP", quality=88, method=5)
    print("Composed campaign_2_1.webp")

    # Build 4x3 QA sheet
    cols, rows = 4, 3
    cw, ch = 320, 240
    pad = 12
    sheet = Image.new("RGB", (cols * (cw + pad) + pad, rows * (ch + pad) + pad), (46, 36, 28))
    for idx, map_id in enumerate(ordered_ids):
        r, c = divmod(idx, cols)
        tile = Image.open(OUT_DIR / f"{map_id}.webp").convert("RGB").resize((cw, ch), Image.Resampling.LANCZOS)
        sheet.paste(tile, (pad + c * (cw + pad), pad + r * (ch + pad)))
    qa_out = ROOT / "test-results" / "polaroids_qa_sheet.png"
    qa_out.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(qa_out)
    print(f"Saved QA contact sheet: {qa_out}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
