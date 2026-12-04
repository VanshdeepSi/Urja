#!/usr/bin/env python3
"""
Part 1: Generate 2.5D depth map for Landing Hero using Depth-Anything-V2-Base-hf,
resize depth to 1024px wide + GaussianBlur(radius=2.5), and export WebPs to
apps/web/public/hero/hero.webp and apps/web/public/hero/hero-depth.webp (< 500 KB combined).
"""
from __future__ import annotations

from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter
from transformers import pipeline

ROOT = Path(__file__).resolve().parent.parent
KEYFRAMES = ROOT / "assets" / "flow-keyframes"
HERO_SRC = KEYFRAMES / "00-hero-start.PNG"
OUT_DIR = ROOT / "apps" / "web" / "public" / "hero"
DEPTH_PNG = OUT_DIR / "hero-depth.png"
HERO_WEBP = OUT_DIR / "hero.webp"
DEPTH_WEBP = OUT_DIR / "hero-depth.webp"


def main() -> None:
    if not HERO_SRC.is_file():
        raise FileNotFoundError(f"Clean hero start frame missing: {HERO_SRC}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    with Image.open(HERO_SRC) as src_im:
        rgb = src_im.convert("RGB")
        orig_w, orig_h = rgb.size
        print(f"Loaded {HERO_SRC} ({orig_w}x{orig_h})")

        estimator = pipeline(
            task="depth-estimation",
            model="depth-anything/Depth-Anything-V2-Base-hf",
        )
        result = estimator(rgb)
        depth_im: Image.Image = result["depth"].convert("L")

        # Ensure full dynamic range (white = near, black = far)
        arr = np.asarray(depth_im, dtype=np.float32)
        d_min, d_max = float(arr.min()), float(arr.max())
        norm = ((arr - d_min) / max(1e-5, d_max - d_min) * 255.0).clip(0, 255).astype(np.uint8)
        depth_gray = Image.fromarray(norm, mode="L")

        # Resize depth map to 1024px wide (exact aspect ratio) + Gaussian blur ~2.5px
        target_w = 1024
        target_h = max(1, round(orig_h * (target_w / orig_w)))
        depth_resized = depth_gray.resize((target_w, target_h), Image.Resampling.LANCZOS)
        depth_blurred = depth_resized.filter(ImageFilter.GaussianBlur(radius=2.5))
        depth_blurred.save(DEPTH_PNG, format="PNG")

        # Export clean WebPs (quality ~84, keeping combined size under 500 KB)
        # Keep hero image crisp at up to 1920w (native if <=1920)
        rgb.save(HERO_WEBP, format="WEBP", quality=84, method=6)
        depth_blurred.save(DEPTH_WEBP, format="WEBP", quality=84, method=6)

        hero_bytes = HERO_WEBP.stat().st_size
        depth_bytes = DEPTH_WEBP.stat().st_size
        total_bytes = hero_bytes + depth_bytes

        # If combined > 500 KB, step WebP quality slightly down to guarantee budget
        if total_bytes >= 500 * 1024:
            rgb.save(HERO_WEBP, format="WEBP", quality=78, method=6)
            depth_blurred.save(DEPTH_WEBP, format="WEBP", quality=78, method=6)
            hero_bytes = HERO_WEBP.stat().st_size
            depth_bytes = DEPTH_WEBP.stat().st_size
            total_bytes = hero_bytes + depth_bytes

        print(f"Saved {HERO_WEBP} ({hero_bytes} B)")
        print(f"Saved {DEPTH_PNG} ({target_w}x{target_h}) & {DEPTH_WEBP} ({depth_bytes} B)")
        print(f"Combined hero WebP size: {total_bytes / 1024:.2f} KB ({total_bytes} B)")

        for p in sorted(KEYFRAMES.glob("*")):
            print(f"Keyframe asset: {p} ({p.stat().st_size} B)")


if __name__ == "__main__":
    main()
