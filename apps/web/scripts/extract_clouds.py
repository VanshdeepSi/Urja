#!/usr/bin/env python3
"""
Extract 30,000-point sculptural 3D ember clouds from the 5 URJA'27 keyframes
using rembg semantic foreground segmentation + 3px morphological closing/dilation
(no brightness thresholding on dark garments/footwear/props).

Distribution per era (30,000 points):
  - 45% (13,500) high-precision edge & highlight contours (Canny + Sobel on mask & luminance)
  - 55% (16,500) volumetric interior with cylindrical EDT + luminance Z-depth thickness
Exports compact Float32 [x, y, z, brightness] binaries to apps/web/public/clouds/*.bin.
"""
from __future__ import annotations

import pathlib
import sys

import cv2
import numpy as np
from rembg import new_session, remove

ROOT = pathlib.Path(__file__).resolve().parents[3]
KEYFRAMES = ROOT / "assets" / "flow-keyframes"
OUT_DIR = ROOT / "apps" / "web" / "public" / "clouds"
PREVIEW_DIR = pathlib.Path(
    r"C:\Users\vansh\.gemini\antigravity\brain\fd91a7db-cd41-4f2f-957c-518ca5c07636\scratch\clouds_preview_v2"
)

WORK_W = 1440
WORK_H = 804  # preserves 16:9 aspect smoothly
POINTS_PER_ERA = 30_000
EDGE_POINTS = int(POINTS_PER_ERA * 0.60)  # 18,000 (60%)
INTERIOR_POINTS = POINTS_PER_ERA - EDGE_POINTS  # 12,000 (40%)


def poly_mask(h: int, w: int, pts_norm: list[tuple[float, float]]) -> np.ndarray:
    pts = np.array([[int(x * w), int(y * h)] for x, y in pts_norm], dtype=np.int32)
    m = np.zeros((h, w), dtype=np.uint8)
    cv2.fillPoly(m, [pts], 255)
    return m


def line_mask(h: int, w: int, p0: tuple[float, float], p1: tuple[float, float], thickness_px: int) -> np.ndarray:
    m = np.zeros((h, w), dtype=np.uint8)
    cv2.line(m, (int(p0[0] * w), int(p0[1] * h)), (int(p1[0] * w), int(p1[1] * h)), 255, thickness_px)
    return m


def keep_connected(mask: np.ndarray, min_area: int = 120, keep_roi: np.ndarray | None = None) -> np.ndarray:
    num, labels, stats, _ = cv2.connectedComponentsWithStats((mask > 0).astype(np.uint8), connectivity=8)
    out = np.zeros_like(mask)
    for lbl in range(1, num):
        area = int(stats[lbl, cv2.CC_STAT_AREA])
        comp = labels == lbl
        if area >= min_area or (keep_roi is not None and area >= 10 and np.any(comp & (keep_roi > 0))):
            out[comp] = 255
    return out


def refine_rembg_mask(name: str, bgr: np.ndarray, session) -> tuple[np.ndarray, np.ndarray | None]:
    h, w = bgr.shape[:2]
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
    lum = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]).astype(np.float32) / 255.0

    # Full semantic foreground alpha mask via rembg (keeps black cleats, socks, sticks, hair intact)
    alpha = remove(rgb, session=session, only_mask=True)
    if alpha.ndim == 3:
        alpha = alpha[:, :, 0]

    # 3px morphological closing & slight dilation before spatial background cleanup
    k3 = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
    bin_mask = (alpha > 96).astype(np.uint8) * 255
    bin_mask = cv2.morphologyEx(bin_mask, cv2.MORPH_CLOSE, k3, iterations=1)
    bin_mask = cv2.dilate(bin_mask, k3, iterations=1)

    depth_hint = None

    if name == "00-hero":
        # Explosive mid-stride sprint drive (IMG_5862.PNG): keep athlete + starting blocks, drop far building/sky/track
        allow = poly_mask(
            h,
            w,
            [
                (0.38, 0.22),
                (0.79, 0.22),
                (0.84, 0.55),
                (0.985, 0.68),
                (0.985, 0.865),
                (0.58, 0.865),
                (0.38, 0.52),
            ],
        )
        bin_mask = cv2.bitwise_and(bin_mask, allow)
        # Ensure planted & trailing dark cleats + rear block are contiguous
        blocks_zone = poly_mask(h, w, [(0.65, 0.72), (0.98, 0.72), (0.98, 0.86), (0.64, 0.86)])
        bin_mask = keep_connected(bin_mask, min_area=180, keep_roi=blocks_zone)

    elif name == "01-aadi":
        # Full-draw archer: keep FULL feet & ankles down to y=0.988 + continuous bow limbs + arrow; REMOVE noisy bowstring scatter
        xs = np.linspace(0, 1, w)[None, :]
        ys = np.linspace(0, 1, h)[:, None]
        bin_mask[:, xs[0] < 0.495] = 0
        bin_mask[:, xs[0] > 0.918] = 0
        bin_mask[ys[:, 0] > 0.988, :] = 0

        # Ensure subtle foot arches & toes down to y=0.988 connected to ankles aren't cropped by rembg alpha taper
        ankles_roi = poly_mask(h, w, [(0.62, 0.88), (0.93, 0.88), (0.93, 0.988), (0.62, 0.988)])
        foot_dark = (ankles_roi > 0) & (alpha > 42)
        bin_mask = cv2.bitwise_or(bin_mask, foot_dark.astype(np.uint8) * 255)

        # Reinforce bow limbs and horizontal arrow shaft (without bowstring)
        bow_limb_roi = poly_mask(h, w, [(0.502, 0.04), (0.672, 0.04), (0.672, 0.65), (0.502, 0.65)])
        blur = cv2.GaussianBlur(lum, (0, 0), 3.0)
        ridge = np.abs(lum - blur)
        bow_strokes = (bow_limb_roi > 0) & ((ridge > 0.05) & (lum > 0.16))
        bin_mask = cv2.bitwise_or(bin_mask, cv2.dilate(bow_strokes.astype(np.uint8) * 255, k3))

        # Suppress noisy bowstring lines between bow tips and draw hand while keeping horizontal arrow, arm & torso
        str_up = line_mask(h, w, (0.656, 0.088), (0.718, 0.275), 14)
        str_dn = line_mask(h, w, (0.661, 0.598), (0.715, 0.415), 14)
        string_corridor = cv2.bitwise_or(str_up, str_dn)
        keep_arrow_band = ((ys >= 0.295) & (ys <= 0.375)) | (xs >= 0.706) | (xs <= 0.656)
        erase_string = (string_corridor > 0) & (~keep_arrow_band)
        bin_mask[erase_string] = 0

        bin_mask = cv2.morphologyEx(bin_mask, cv2.MORPH_CLOSE, k3, iterations=1)
        bin_mask = keep_connected(bin_mask, min_area=140, keep_roi=bow_limb_roi)

    elif name == "02-virasat":
        # Low crouched field-hockey drag-flick: lean razor-sharp carbon stick & J-hook, empty ball pocket
        allow = poly_mask(
            h,
            w,
            [
                (0.51, 0.17),
                (0.84, 0.17),
                (0.975, 0.45),
                (0.975, 0.855),
                (0.325, 0.855),
                (0.325, 0.66),
                (0.495, 0.62),
                (0.51, 0.35),
            ],
        )
        bin_mask = cv2.bitwise_and(bin_mask, allow)
        # Lean crisp stick corridor & lower-half U-shaped J-hook arc (open pocket on top for ball launch)
        stick_line = line_mask(h, w, (0.356, 0.766), (0.652, 0.622), 11)
        hook_arc = np.zeros((h, w), dtype=np.uint8)
        cv2.ellipse(
            hook_arc,
            (int(0.361 * w), int(0.742 * h)),
            (int(0.016 * w), int(0.019 * w)),
            15,
            10,
            210,
            255,
            5,
        )
        blur = cv2.GaussianBlur(lum, (0, 0), 2.5)
        stick_edges = ((stick_line > 0) | (hook_arc > 0)) & ((lum < 0.26) | (np.abs(lum - blur) > 0.04))
        # Clear loose rembg glow/ball around the hook & lower stick so ONLY the crisp dark stick + J-hook remain
        stick_trim_zone = line_mask(h, w, (0.335, 0.775), (0.585, 0.655), 36)
        cv2.circle(stick_trim_zone, (int(0.374 * w), int(0.742 * h)), int(0.042 * w), 255, -1)
        bin_mask[stick_trim_zone > 0] = 0
        bin_mask = cv2.bitwise_or(bin_mask, stick_edges.astype(np.uint8) * 255)
        bin_mask = cv2.morphologyEx(bin_mask, cv2.MORPH_CLOSE, k3, iterations=1)
        bin_mask = keep_connected(bin_mask, min_area=120, keep_roi=cv2.bitwise_or(stick_line, hook_arc))

    elif name == "03-udaan":
        # Forward cover-drive batsman (03-udaan-coverdrive.jpg): keep full cleats + helmet + extended bat, strip bottom-right star watermark
        allow = poly_mask(
            h,
            w,
            [
                (0.28, 0.10),
                (0.76, 0.10),
                (0.915, 0.68),
                (0.905, 0.805),
                (0.892, 0.825),
                (0.892, 0.965),
                (0.28, 0.965),
            ],
        )
        bat_roi = line_mask(h, w, (0.320, 0.725), (0.455, 0.435), 24)
        helmet_roi = poly_mask(h, w, [(0.52, 0.12), (0.63, 0.12), (0.63, 0.27), (0.52, 0.27)])
        rim_fg = ((alpha > 64) | ((lum > 0.11) & (allow > 0))).astype(np.uint8) * 255
        bin_mask = cv2.bitwise_or(bin_mask, rim_fg)
        bin_mask = cv2.bitwise_and(bin_mask, allow)
        # Hard-erase any residual pixels inside bottom-right watermark corner (x > 0.884, y > 0.805)
        xs_grid = np.linspace(0, 1, w)[None, :]
        ys_grid = np.linspace(0, 1, h)[:, None]
        bin_mask[(xs_grid > 0.884) & (ys_grid > 0.805)] = 0
        bin_mask = cv2.morphologyEx(bin_mask, cv2.MORPH_CLOSE, k3, iterations=1)
        bin_mask = keep_connected(bin_mask, min_area=140, keep_roi=cv2.bitwise_or(bat_roi, helmet_roi))

    elif name == "04-vijay":
        # Javelin thrower start frame (04-vijay-start.PNG): ensure planted front foot & javelin continuous
        jav_roi = line_mask(h, w, (0.626, 0.148), (0.996, 0.470), 22)
        allow = poly_mask(
            h,
            w,
            [
                (0.495, 0.19),
                (0.905, 0.19),
                (0.905, 0.915),
                (0.515, 0.915),
                (0.495, 0.36),
            ],
        )
        allow = cv2.bitwise_or(allow, jav_roi)
        bin_mask = cv2.bitwise_and(bin_mask, allow)
        # Ensure golden javelin shaft stays razor crisp
        blur = cv2.GaussianBlur(lum, (0, 0), 2.5)
        jav_px = (jav_roi > 0) & ((lum - blur > 0.035) | (lum > 0.30))
        bin_mask = cv2.bitwise_or(bin_mask, jav_px.astype(np.uint8) * 255)
        bin_mask = cv2.morphologyEx(bin_mask, cv2.MORPH_CLOSE, k3, iterations=1)
        bin_mask = keep_connected(bin_mask, min_area=110, keep_roi=jav_roi)

    return (bin_mask > 0).astype(np.uint8) * 255, depth_hint


def sample_point_cloud(
    name: str, bgr: np.ndarray, mask: np.ndarray, depth_hint: np.ndarray | None, rng: np.random.Generator
) -> np.ndarray:
    h, w = mask.shape
    rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]

    bin_mask = (mask > 127).astype(np.uint8)
    if bin_mask.sum() < 500:
        raise RuntimeError(f"Empty foreground mask for {name}")

    # 1. Edge & Contour map (45% budget): Canny on mask + Canny/Scharr internal detail contours
    gray_u8 = (lum * 255.0).astype(np.uint8)
    canny_mask = cv2.Canny(bin_mask * 255, 80, 180).astype(np.float32) / 255.0
    canny_img = (cv2.Canny(gray_u8, 45, 130).astype(np.float32) / 255.0) * bin_mask.astype(np.float32)

    gx = cv2.Scharr(lum, cv2.CV_32F, 1, 0) / 16.0
    gy = cv2.Scharr(lum, cv2.CV_32F, 0, 1) / 16.0
    scharr = np.hypot(gx, gy)
    scharr = np.clip(scharr / max(1e-5, float(np.percentile(scharr[bin_mask > 0], 98))), 0.0, 1.0) * bin_mask

    eroded = cv2.erode(bin_mask, np.ones((3, 3), np.uint8), iterations=1)
    rim = (bin_mask - eroded).astype(np.float32)

    edge_weight = (0.45 * rim + 0.30 * canny_mask + 0.15 * canny_img + 0.10 * scharr).astype(np.float64)
    if name == "02-virasat":
        # Sharpen hockey stick bottom & curved J-hook contour (doubled density)
        stick_focus = line_mask(h, w, (0.34, 0.77), (0.60, 0.65), 32) > 0
        hook_focus = line_mask(h, w, (0.335, 0.768), (0.42, 0.745), 42) > 0
        edge_weight[stick_focus] *= 6.8
        edge_weight[hook_focus] *= 1.6
    elif name == "03-udaan":
        # Boost density along extended cover-drive cricket bat face & blade edge
        bat_focus = line_mask(h, w, (0.320, 0.725), (0.455, 0.435), 28) > 0
        edge_weight[bat_focus] *= 3.8
    edge_weight *= bin_mask.astype(np.float64)
    if edge_weight.sum() <= 0:
        edge_weight = bin_mask.astype(np.float64)
    p_edge = (edge_weight / edge_weight.sum()).ravel()

    # 2. Volumetric Interior map (58% budget on 00-hero for solid torso/thighs; 40% otherwise)
    edge_cnt = int(POINTS_PER_ERA * 0.42) if name == "00-hero" else EDGE_POINTS
    interior_cnt = POINTS_PER_ERA - edge_cnt
    interior_weight = np.where(bin_mask > 0, (0.70 + 0.30 * lum) if name == "00-hero" else (0.55 + 0.45 * lum), 0.0).astype(np.float64)
    p_interior = (interior_weight / interior_weight.sum()).ravel()

    idx_edge = rng.choice(h * w, size=edge_cnt, replace=True, p=p_edge)
    idx_int = rng.choice(h * w, size=interior_cnt, replace=True, p=p_interior)
    idx = np.concatenate([idx_edge, idx_int])

    py = (idx // w).astype(np.float32)
    px = (idx % w).astype(np.float32)
    py_j = py + rng.uniform(-0.42, 0.42, size=POINTS_PER_ERA).astype(np.float32)
    px_j = px + rng.uniform(-0.42, 0.42, size=POINTS_PER_ERA).astype(np.float32)

    # 3D Sculptural Thickness (Z): smooth cylindrical EDT + luminance surface curvature
    edt = cv2.distanceTransform(bin_mask, cv2.DIST_L2, 5).astype(np.float32)
    edt_scale = max(16.0, float(np.percentile(edt[bin_mask > 0], 96)) * 0.85)
    vol = np.sqrt(np.clip(edt / edt_scale, 0.0, 1.0))

    yi, xi = py.astype(np.int32), px.astype(np.int32)
    p_lum = lum[yi, xi]
    p_rim = rim[yi, xi]
    p_scharr = scharr[yi, xi]
    p_vol = vol[yi, xi]

    sign_z = rng.choice(np.array([-1.0, 1.0], dtype=np.float32), size=POINTS_PER_ERA, p=[0.42, 0.58])
    z_val = sign_z * p_vol * 0.30 + (p_lum - 0.30) * 0.22 + rng.normal(0.0, 0.015, size=POINTS_PER_ERA).astype(np.float32)
    if depth_hint is not None:
        d_px = depth_hint[yi, xi]
        z_val = 0.55 * z_val + 0.45 * ((d_px - 0.55) * 0.9)

    # Normalize aspect-preserved silhouette to centered canonical box in [-1, 1]
    xmin, xmax = float(np.percentile(px_j, 0.15)), float(np.percentile(px_j, 99.85))
    ymin, ymax = float(np.percentile(py_j, 0.15)), float(np.percentile(py_j, 99.85))
    cx = 0.5 * (xmin + xmax)
    cy = 0.5 * (ymin + ymax)
    span_x = max(1.0, xmax - xmin)
    span_y = max(1.0, ymax - ymin)
    scale = 1.92 / max(span_x * 0.92, span_y)

    x_norm = (px_j - cx) * scale
    y_norm = -(py_j - cy) * scale  # Y-up in Three.js
    z_norm = np.clip(z_val, -0.58, 0.58).astype(np.float32)

    # Edge points get extra ember contour radiance while interior dark garments still glow cleanly >= 0.24
    is_edge = np.zeros(POINTS_PER_ERA, dtype=np.float32)
    is_edge[:edge_cnt] = 0.18
    bright = np.clip(0.24 + 0.48 * np.power(p_lum, 0.82) + 0.26 * p_rim + 0.18 * p_scharr + is_edge, 0.22, 1.0).astype(
        np.float32
    )

    if name == "03-udaan":
        for label, (rx, ry) in (
            ("grip", (0.445, 0.440)),
            ("sweet_spot", (0.375, 0.610)),
            ("bat_tip", (0.324, 0.720)),
            ("front_toe", (0.555, 0.935)),
            ("back_toe", (0.865, 0.930)),
        ):
            nx = (rx * w - cx) * scale
            ny = -(ry * h - cy) * scale
            print(f"  [03-udaan landmark] {label}: canonical=({nx:+.4f}, {ny:+.4f})")

    cloud = np.stack([x_norm, y_norm, z_norm, bright], axis=1).astype(np.float32)
    # Shuffle uniformly so 15k mobile prefix is stratified across 60% contours + 40% volume
    perm = rng.permutation(POINTS_PER_ERA)
    return np.ascontiguousarray(cloud[perm], dtype=np.float32)


def render_preview(name: str, cloud: np.ndarray, mask: np.ndarray) -> None:
    PREVIEW_DIR.mkdir(parents=True, exist_ok=True)
    size = 760
    canvas = np.full((size, size, 3), (8, 9, 8), dtype=np.uint8)
    xs = np.clip(((cloud[:, 0] / 2.2 + 0.5) * size).astype(np.int32), 0, size - 1)
    ys = np.clip(((-cloud[:, 1] / 2.2 + 0.5) * size).astype(np.int32), 0, size - 1)
    bs = cloud[:, 3]
    for x, y, b in zip(xs, ys, bs):
        r = int(min(255, 165 + b * 90))
        g = int(min(255, 75 + b * 145))
        bl = int(min(255, 30 + b * 145))
        canvas[y, x] = (bl, g, r)
    cv2.imwrite(str(PREVIEW_DIR / f"{name}_cloud.png"), canvas)
    cv2.imwrite(str(PREVIEW_DIR / f"{name}_mask.png"), mask)


SOURCES = [
    ("00-hero", "IMG_5862.PNG"),
    ("01-aadi", "01-aadi-start.PNG"),
    ("02-virasat", "02-virasat-dragflick.jpg"),
    ("03-udaan", "03-udaan-coverdrive.jpg"),
    ("04-vijay", "04-vijay-start.PNG"),
]


def main() -> int:
    only = sys.argv[1] if len(sys.argv) > 1 else None
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    rng = np.random.default_rng(2027)
    session = new_session("u2net")
    for out_name, src_file in SOURCES:
        if only and out_name != only:
            continue
        src_path = KEYFRAMES / src_file
        if not src_path.exists():
            print(f"MISSING source image: {src_path}", file=sys.stderr)
            return 1
        bgr_full = cv2.imread(str(src_path))
        bgr = cv2.resize(bgr_full, (WORK_W, WORK_H), interpolation=cv2.INTER_AREA)
        mask, depth_hint = refine_rembg_mask(out_name, bgr, session)
        cloud = sample_point_cloud(out_name, bgr, mask, depth_hint, rng)
        out_bin = OUT_DIR / f"{out_name}.bin"
        cloud.tofile(out_bin)
        render_preview(out_name, cloud, mask)
        fg_pct = 100.0 * float((mask > 0).sum()) / float(mask.size)
        print(
            f"{out_name} ({src_file}): mask={fg_pct:.1f}% -> {out_bin.name} ({out_bin.stat().st_size} B) "
            f"x=[{cloud[:,0].min():.2f},{cloud[:,0].max():.2f}] y=[{cloud[:,1].min():.2f},{cloud[:,1].max():.2f}] "
            f"z=[{cloud[:,2].min():.2f},{cloud[:,2].max():.2f}]"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
