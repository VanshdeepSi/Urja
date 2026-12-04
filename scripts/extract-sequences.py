#!/usr/bin/env python3
"""
Phase 1: Clean bottom-right watermark (diamond mask inpaint + 3% safety crop),
apply 3D render grade, and extract 20 fps 1920x1080 WebP image sequences into
apps/web/public/sequences/{id}/.
Auto-generates apps/web/src/journey/sequenceConfig.ts with exact frame counts.
"""
from __future__ import annotations

import importlib.util
import json
import subprocess
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
VIDEO_DIR = ROOT / "assets" / "flow-videos"
OUT_ROOT = ROOT / "apps" / "web" / "public" / "sequences"
CONFIG_OUT = ROOT / "apps" / "web" / "src" / "journey" / "sequenceConfig.ts"

VF_CHAIN = (
    "fps=20,"
    "crop=iw*0.97:ih*0.97:0:0,"
    "scale=1920:1080:flags=lanczos,"
    "unsharp=5:5:0.85:5:5:0.0,"
    "eq=contrast=1.08:brightness=-0.03:saturation=0.92,"
    "noise=alls=7:allf=t+u"
)

SEQUENCES = [
    {"id": "hero", "candidates": ["00-hero.mp4", "00- hero.mp4", "00 hero.mp4"], "tint": "#D98A4E", "wm": True},
    {"id": "aadi", "candidates": ["01-aadi.mp4", "01 aadi.mp4"], "tint": "#D98A4E", "wm": True},
    {"id": "virasat", "candidates": ["02-virasat.mp4", "02 virasat.mp4"], "tint": "#7C7FE6", "wm": True},
    {"id": "udaan", "candidates": ["03-udaan.mp4", "03 udaan.mp4"], "tint": "#5B9BF2", "wm": False},
    {"id": "vijay", "candidates": ["04-vijay.mp4", "04 vijay.mp4"], "tint": "#E8B84B", "wm": True},
]


def resolve_video(candidates: list[str]) -> Path:
    for name in candidates:
        p = VIDEO_DIR / name
        if p.is_file():
            return p
    raise FileNotFoundError(f"Missing video in {VIDEO_DIR}: tried {candidates}")


def build_sparkle_mask(ref_video: Path) -> np.ndarray:
    """Measure the exact static 4-point sparkle diamond in bottom-right 1920x1080 space."""
    x0, y0, size, R = 1694, 854, 91, 45
    cap = cv2.VideoCapture(str(ref_video))
    fs = []
    for _ in range(60):
        ok, f = cap.read()
        if not ok:
            break
        fs.append(f[y0 : y0 + size, x0 : x0 + size].astype(np.float32))
    cap.release()
    med = np.median(fs, axis=0)
    ys, xs = np.mgrid[-R : R + 1, -R : R + 1]
    d_star = (np.abs(xs) ** 0.55) + (np.abs(ys) ** 0.55)
    bg_mask = (ys >= -10) & (d_star > 8.1)
    A = np.column_stack([xs[bg_mask], ys[bg_mask], np.ones(bg_mask.sum())])
    plane = np.zeros_like(med)
    for c in range(3):
        coef, _, _, _ = np.linalg.lstsq(A, med[:, :, c][bg_mask], rcond=None)
        plane[:, :, c] = coef[0] * xs + coef[1] * ys + coef[2]
    diff_luma = np.maximum(0.0, (med - plane).mean(axis=2))
    sym = np.zeros_like(diff_luma)
    for dy in range(0, R + 1):
        for dx in range(0, R + 1):
            v = min(diff_luma[R + dy, R + dx], diff_luma[R + dy, R - dx])
            if (dx**0.55 + dy**0.55) > 7.75:
                v = 0.0
            for sy in (-1, 1):
                for sx in (-1, 1):
                    sym[R + sy * dy, R + sx * dx] = v

    bmask = (sym > 7.5).astype(np.uint8) * 255
    bmask = cv2.dilate(bmask, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9)))
    full_mask = np.zeros((1080, 1920), np.uint8)
    full_mask[y0 : y0 + size, x0 : x0 + size] = bmask
    return full_mask


def run_extract(src: Path, dst_dir: Path, wm_mask: np.ndarray | None) -> int:
    dst_dir.mkdir(parents=True, exist_ok=True)
    for old in dst_dir.glob("frame-*.webp"):
        old.unlink()

    pattern = str(dst_dir / "frame-%03d.webp")

    if wm_mask is None:
        cmd = [
            "ffmpeg", "-y", "-v", "error", "-i", str(src),
            "-vf", VF_CHAIN, "-f", "image2", "-c:v", "libwebp",
            "-quality", "82", "-lossless", "0", pattern,
        ]
        subprocess.run(cmd, check=True)
    else:
        cap = cv2.VideoCapture(str(src))
        w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
        h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
        fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
        cmd = [
            "ffmpeg", "-y", "-v", "error",
            "-f", "rawvideo", "-vcodec", "rawvideo",
            "-pix_fmt", "bgr24", "-s", f"{w}x{h}", "-r", f"{fps:.6f}",
            "-i", "-",
            "-vf", VF_CHAIN, "-f", "image2", "-c:v", "libwebp",
            "-quality", "82", "-lossless", "0", pattern,
        ]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        assert proc.stdin is not None
        mask = wm_mask if (w == 1920 and h == 1080) else cv2.resize(wm_mask, (w, h), interpolation=cv2.INTER_NEAREST)
        while True:
            ok, frame = cap.read()
            if not ok:
                break
            cleaned = cv2.inpaint(frame, mask, 5, cv2.INPAINT_TELEA)
            proc.stdin.write(cleaned.tobytes())
        cap.release()
        proc.stdin.close()
        rc = proc.wait()
        if rc != 0:
            raise subprocess.CalledProcessError(rc, cmd)

    frames = sorted(dst_dir.glob("frame-*.webp"))
    return len(frames)


def main() -> None:
    wm_mask = build_sparkle_mask(resolve_video(SEQUENCES[-1]["candidates"]))
    counts: dict[str, int] = {}
    for seq in SEQUENCES:
        src = resolve_video(seq["candidates"])
        dst_dir = OUT_ROOT / seq["id"]
        print(f"Extracting {seq['id']} from '{src.name}' (wm_clean={seq['wm']}) -> {dst_dir} ...")
        n = run_extract(src, dst_dir, wm_mask if seq["wm"] else None)
        counts[seq["id"]] = n
        print(f"  -> {n} WebP frames (1920x1080)")

    fg_count = 0
    fg_dir = OUT_ROOT / "hero-fg"
    fg_dir.mkdir(parents=True, exist_ok=True)
    for old in fg_dir.glob("frame-*.webp"):
        old.unlink()

    if importlib.util.find_spec("rembg") is not None:
        print("rembg detected: generating hero-fg cutouts ...")
        from PIL import Image
        from rembg import remove  # type: ignore

        for frame_path in sorted((OUT_ROOT / "hero").glob("frame-*.webp")):
            with Image.open(frame_path) as im:
                cut = remove(im.convert("RGBA"))
                cut.save(fg_dir / frame_path.name, "WEBP", quality=85)
                fg_count += 1
        print(f"  -> {fg_count} foreground cutout frames")
    else:
        print("rembg not installed: skipping optional hero-fg cutout generation.")

    config_ts = f"""// Auto-generated by scripts/extract-sequences.py — exact extracted frame counts & rim tints.
export type SequenceId = 'hero' | 'aadi' | 'virasat' | 'udaan' | 'vijay'

export interface SequenceSpec {{
  id: SequenceId
  frames: number
  tint: string
}}

export const HERO_FG_FRAMES = {fg_count}

export const SEQUENCE_SPECS: Record<SequenceId, SequenceSpec> = {{
  hero: {{ id: 'hero', frames: {counts['hero']}, tint: '#D98A4E' }},
  aadi: {{ id: 'aadi', frames: {counts['aadi']}, tint: '#D98A4E' }},
  virasat: {{ id: 'virasat', frames: {counts['virasat']}, tint: '#7C7FE6' }},
  udaan: {{ id: 'udaan', frames: {counts['udaan']}, tint: '#5B9BF2' }},
  vijay: {{ id: 'vijay', frames: {counts['vijay']}, tint: '#E8B84B' }},
}}
"""
    CONFIG_OUT.write_text(config_ts, encoding="utf-8")
    print(f"Updated {CONFIG_OUT}")
    print("SUMMARY:", json.dumps({"counts": counts, "hero_fg": fg_count}))


if __name__ == "__main__":
    main()
