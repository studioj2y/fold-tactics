#!/usr/bin/env python3
"""
Foldout Tactics — Automated Papercraft Craft Metrics Gate (P3.1)

Self-contained zero-external-repo visual craft analyzer for Playwright screenshots.
Computes luminance percentiles, saturation, shadow warmth, flat-region ratio,
paper tooth RMS, and pure-black pixel ratio, then evaluates profile thresholds
and writes a structured JSON report to artifacts/visual-qa/craft-report.json.
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image


DEFAULT_SHOTS: list[tuple[str, str]] = [
    ("qa/screenshots/desktop-1280x720-diorama.png", "tactical_diorama"),
    ("qa/screenshots/g2_hex_macro_3x_tanks.png", "tactical_diorama"),
    ("qa/screenshots/m3a-prologue-sticky-1280x720.png", "sticky_overlay_hud"),
    ("qa/screenshots/fhd-1920x1080-match-hud.png", "tactical_diorama"),
]

PROFILES: dict[str, dict[str, tuple[float | None, float | None]]] = {
    "tactical_diorama": {
        "lumaP50": (0.40, 0.88),
        "satMean": (0.09, 0.44),
        "shadowWarmth": (0.06, None),
        "toothRms": (0.007, None),
        "pureBlackPct": (None, 0.50),
    },
    "sticky_overlay_hud": {
        "lumaP50": (0.40, 0.90),
        "satMean": (0.07, 0.44),
        "shadowWarmth": (0.06, None),
        "toothRms": (0.006, None),
        "pureBlackPct": (None, 0.50),
    },
}


def analyze_image(image_path: Path) -> dict[str, float]:
    with Image.open(image_path) as raw:
        rgb = np.asarray(raw.convert("RGB"), dtype=np.float32) / 255.0

    r = rgb[:, :, 0]
    g = rgb[:, :, 1]
    b = rgb[:, :, 2]

    luma = 0.2126 * r + 0.7152 * g + 0.0722 * b
    luma_p5 = float(np.percentile(luma, 5))
    luma_p50 = float(np.percentile(luma, 50))
    luma_p95 = float(np.percentile(luma, 95))

    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    delta = cmax - cmin
    sat = np.where(cmax > 1e-5, delta / np.maximum(cmax, 1e-5), 0.0)
    sat_mean = float(np.mean(sat))

    # Shadow warmth on darkest 20% pixels: (R - B) / max(R + G + B, 1e-4)
    p20 = float(np.percentile(luma, 20))
    shadow_mask = luma <= p20
    s_r = float(np.mean(r[shadow_mask]))
    s_g = float(np.mean(g[shadow_mask]))
    s_b = float(np.mean(b[shadow_mask]))
    shadow_warmth = (s_r - s_b) / max(s_r + s_g + s_b, 1e-4)

    # Local gradient & high-frequency tooth RMS
    gx = np.abs(luma[:, 1:] - luma[:, :-1])
    gy = np.abs(luma[1:, :] - luma[:-1, :])
    grad = np.zeros_like(luma)
    grad[:, :-1] += gx
    grad[:-1, :] += gy
    flat_pct = float(np.mean(grad < 0.008) * 100.0)

    # 3x3 box blur residual for high-frequency paper tooth RMS
    padded = np.pad(luma, 1, mode="edge")
    blur = (
        padded[:-2, :-2] + padded[:-2, 1:-1] + padded[:-2, 2:]
        + padded[1:-1, :-2] + padded[1:-1, 1:-1] + padded[1:-1, 2:]
        + padded[2:, :-2] + padded[2:, 1:-1] + padded[2:, 2:]
    ) / 9.0
    tooth_rms = float(np.sqrt(np.mean((luma - blur) ** 2)))

    # Pure black pixel percentage (all channels <= 2/255)
    pure_black_pct = float(np.mean((r <= 2.0 / 255.0) & (g <= 2.0 / 255.0) & (b <= 2.0 / 255.0)) * 100.0)

    # Corner-to-centre luminance ratio (checks studio gobo/vignette balance)
    h, w = luma.shape
    ch, cw = max(1, h // 5), max(1, w // 5)
    corners = np.concatenate([
        luma[:ch, :cw].ravel(),
        luma[:ch, -cw:].ravel(),
        luma[-ch:, :cw].ravel(),
        luma[-ch:, -cw:].ravel(),
    ])
    centre = luma[h // 4 : (3 * h) // 4, w // 4 : (3 * w) // 4]
    corner_centre = float(np.mean(corners) / max(float(np.mean(centre)), 1e-4))

    return {
        "lumaP5": round(luma_p5, 4),
        "lumaP50": round(luma_p50, 4),
        "lumaP95": round(luma_p95, 4),
        "satMean": round(sat_mean, 4),
        "shadowWarmth": round(shadow_warmth, 4),
        "flatPct": round(flat_pct, 2),
        "toothRms": round(tooth_rms, 5),
        "pureBlackPct": round(pure_black_pct, 3),
        "cornerCentre": round(corner_centre, 4),
    }


def evaluate_profile(metrics: dict[str, float], profile_name: str) -> list[str]:
    rules = PROFILES.get(profile_name, PROFILES["tactical_diorama"])
    failures: list[str] = []
    for key, (lo, hi) in rules.items():
        val = metrics[key]
        if lo is not None and val < lo:
            failures.append(f"{key}={val} < min {lo}")
        if hi is not None and val > hi:
            failures.append(f"{key}={val} > max {hi}")
    return failures


def main() -> int:
    parser = argparse.ArgumentParser(description="Foldout Tactics Papercraft Metrics Gate")
    parser.add_argument("shots", nargs="*", help="Optional explicit screenshot paths to audit")
    parser.add_argument(
        "--profile",
        default="tactical_diorama",
        choices=sorted(PROFILES.keys()),
        help="Threshold profile when explicit shots are passed",
    )
    parser.add_argument(
        "--report",
        default="artifacts/visual-qa/craft-report.json",
        help="Output JSON report path",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Fail with non-zero exit code when any screenshot is missing",
    )
    args = parser.parse_args()

    repo_root = Path(__file__).resolve().parents[2]
    targets: list[tuple[Path, str]] = []
    if args.shots:
        for s in args.shots:
            p = Path(s)
            targets.append((p if p.is_absolute() else repo_root / p, args.profile))
    else:
        for rel, prof in DEFAULT_SHOTS:
            targets.append((repo_root / rel, prof))

    results: list[dict[str, Any]] = []
    total_failures = 0
    evaluated = 0

    print(
        f"{'Screenshot':<40} {'Profile':<18} {'lumaP50':>7} {'sat':>6} {'warmth':>7} "
        f"{'tooth':>7} {'flat%':>6} {'blk%':>6} {'Status':>6}"
    )
    print("-" * 112)

    for shot_path, profile in targets:
        rel_label = (
            str(shot_path.relative_to(repo_root)).replace("\\", "/")
            if shot_path.is_relative_to(repo_root)
            else str(shot_path)
        )
        if not shot_path.exists():
            status = "MISS"
            if args.strict:
                total_failures += 1
            results.append({"path": rel_label, "profile": profile, "status": status, "failures": ["file missing"]})
            print(f"{rel_label:<40} {profile:<18} {'-':>7} {'-':>6} {'-':>7} {'-':>7} {'-':>6} {'-':>6} {status:>6}")
            continue

        evaluated += 1
        metrics = analyze_image(shot_path)
        failures = evaluate_profile(metrics, profile)
        status = "PASS" if not failures else "FAIL"
        if failures:
            total_failures += 1

        results.append({
            "path": rel_label,
            "profile": profile,
            "status": status,
            "metrics": metrics,
            "failures": failures,
        })
        print(
            f"{rel_label:<40} {profile:<18} {metrics['lumaP50']:>7.3f} {metrics['satMean']:>6.3f} "
            f"{metrics['shadowWarmth']:>7.3f} {metrics['toothRms']:>7.4f} {metrics['flatPct']:>6.1f} "
            f"{metrics['pureBlackPct']:>6.2f} {status:>6}"
        )
        for fail in failures:
            print(f"    -> FAIL: {fail}")

    report_path = Path(args.report)
    if not report_path.is_absolute():
        report_path = repo_root / report_path
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_payload = {
        "evaluated": evaluated,
        "failed": total_failures,
        "status": "PASS" if total_failures == 0 and evaluated > 0 else ("EMPTY" if evaluated == 0 else "FAIL"),
        "results": results,
    }
    report_path.write_text(json.dumps(report_payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"\nReport written to {report_path}")

    if evaluated == 0:
        print("No screenshots found to audit. Run Playwright visual tests first.")
        return 1 if args.strict else 0
    return 0 if total_failures == 0 else 1


if __name__ == "__main__":
    sys.exit(main())
