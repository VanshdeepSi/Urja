"""Generate and optimize 1920x1080 horizon-locked backdrop plates (raw PNG + <120KB WebP).

Uses the newly provided packed cricket stadium (udaan.png) and Tokyo 2021 slatted
canopy stadium (vijay.png) for stages 03 & 04, plus preserves the natural diagonal
wet track perspective on 00-hero-bg for strict 3D particle lane alignment.
"""
from __future__ import annotations

from pathlib import Path
import cv2
import numpy as np
from PIL import Image

ARTIFACT_DIR = Path(
    r"C:\Users\vansh\.gemini\antigravity\brain\fd91a7db-cd41-4f2f-957c-518ca5c07636"
)
UPLOAD_DIR = ARTIFACT_DIR / ".user_uploaded"
ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "raw-backdrops"
OUT_DIR = ROOT / "public" / "backdrops"
W, H = 1920, 1080
HORIZON_Y = int(round(H * 0.74))  # 799 px -> bottom 26% is ground plane
OBSIDIAN = np.array([7, 6, 6], dtype=np.float32)


def load_cover(path: Path) -> np.ndarray:
    img = cv2.imread(str(path), cv2.IMREAD_COLOR)
    if img is None:
        raise FileNotFoundError(path)
    img = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).astype(np.float32)
    ih, iw = img.shape[:2]
    scale = max(W / iw, H / ih)
    nw, nh = int(round(iw * scale)), int(round(ih * scale))
    resized = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_LANCZOS4)
    x0 = (nw - W) // 2
    y0 = (nh - H) // 2
    return resized[y0 : y0 + H, x0 : x0 + W]


def apply_obsidian_left_fade(
    canvas: np.ndarray, x_black: float = 0.22, x_clear: float = 0.46, floor_keep: float = 0.0
) -> np.ndarray:
    """Fade left side into #070606 obsidian while optionally keeping subtle floor cue."""
    xs = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :, None]
    t = np.clip((xs - x_black) / (x_clear - x_black), 0.0, 1.0)
    mask = t * t * (3.0 - 2.0 * t)
    if floor_keep > 0.0:
        ys = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
        f = np.clip((ys - 0.72) / 0.28, 0.0, 1.0)
        mask = np.maximum(mask, floor_keep * f * np.clip((xs - 0.14) / 0.30, 0.0, 1.0))
    return canvas * mask + OBSIDIAN * (1.0 - mask)


def add_film_grain(img: np.ndarray, seed: int, strength: float = 2.0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    noise = rng.normal(0.0, strength, (H, W, 1)).astype(np.float32)
    return np.clip(img + noise, 0.0, 255.0)


def synth_ground_noise(seed: int, scale_x: int = 380, scale_y: int = 110) -> np.ndarray:
    rng = np.random.default_rng(seed)
    low = rng.normal(0.0, 1.0, (scale_y, scale_x)).astype(np.float32)
    hi = rng.normal(0.0, 0.42, (H - HORIZON_Y, W)).astype(np.float32)
    tex = cv2.resize(low, (W, H - HORIZON_Y), interpolation=cv2.INTER_CUBIC) + hi
    return tex[:, :, None]


def build_hero() -> np.ndarray:
    """Preserve real diagonal amber-lit running track receding toward TIET building (horizon ~74%)."""
    src = load_cover(ARTIFACT_DIR / "thapar_night_track_backdrop_1796334663754.jpg")
    # Original track horizon sits at y=0.625; shift down ~118px cleanly (top dark sky pads seamlessly with obsidian)
    shift_y = 118
    canvas = np.full((H, W, 3), OBSIDIAN, dtype=np.float32)
    canvas[shift_y:, :] = src[: H - shift_y, :]
    # Extend top sky fade smoothly into shifted upper band so no edge appears
    blend_h = 64
    alpha = np.linspace(0.0, 1.0, blend_h, dtype=np.float32)[:, None, None]
    canvas[shift_y : shift_y + blend_h, :] = (
        OBSIDIAN * (1.0 - alpha) + src[:blend_h, :] * alpha
    )
    # Darken left 44% softly while letting diagonal amber track glow on center-right
    canvas = apply_obsidian_left_fade(canvas, x_black=0.18, x_clear=0.45, floor_keep=0.16)
    return add_film_grain(canvas, 11)


def build_aadi() -> np.ndarray:
    """Temple courtyard with main carved dark stone pillar standing squarely at ~49% X for mid-stage target overlay."""
    src = load_cover(ARTIFACT_DIR / "temple_courtyard_backdrop_1796334669886.jpg")
    # Crop with minimal X shift so the foreground stone pillar sits near x = 0.485 (right of left-44% copy zone)
    crop_src = src[20:1010, 16:1920]
    canvas = cv2.resize(crop_src, (W, H), interpolation=cv2.INTER_LANCZOS4)

    gh = H - HORIZON_Y
    floor_src = cv2.resize(src[895:1075, 16:1920], (W, gh), interpolation=cv2.INTER_LANCZOS4)
    canvas[HORIZON_Y:] = floor_src * 0.86

    xs = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :, None]
    ys = np.linspace(0.0, 1.0, H, dtype=np.float32)[:, None, None]
    seam = np.exp(-((ys - 0.74) / 0.015) ** 2)
    canvas *= 1.0 - 0.25 * seam
    pillar_zone = np.exp(-((xs - 0.485) ** 2) / (0.048 ** 2)) * np.exp(-((ys - 0.56) ** 2) / (0.16 ** 2))
    canvas *= 1.0 - 0.24 * pillar_zone

    canvas = apply_obsidian_left_fade(canvas, x_black=0.20, x_clear=0.43, floor_keep=0.08)
    return add_film_grain(canvas, 22)


def build_virasat() -> np.ndarray:
    src = load_cover(ARTIFACT_DIR / "virasat_stadium_plate_v2_1796329721612.jpg")
    upper = cv2.resize(src[40:840, :], (W, HORIZON_Y), interpolation=cv2.INTER_LANCZOS4)
    canvas = np.zeros((H, W, 3), dtype=np.float32)
    canvas[:HORIZON_Y] = upper

    ys_up = np.linspace(0.0, 1.0, HORIZON_Y, dtype=np.float32)[:, None, None]
    up_fade = np.exp(-((1.0 - ys_up) / 0.14) ** 2)
    canvas[:HORIZON_Y] = canvas[:HORIZON_Y] * (1.0 - 0.55 * up_fade) + np.array([10, 14, 24], dtype=np.float32) * (0.55 * up_fade)

    gh = H - HORIZON_Y
    y_norm = np.linspace(0.0, 1.0, gh, dtype=np.float32)[:, None, None]
    x_norm = np.linspace(0.0, 1.0, W, dtype=np.float32)[None, :, None]
    tex = synth_ground_noise(303, 420, 100)

    turf = np.array([9, 13, 22], dtype=np.float32) + np.array([12, 20, 36], dtype=np.float32) * (
        0.30 + 0.70 * np.exp(-((x_norm - 0.68) ** 2) / 0.15)
    ) * (0.45 + 0.55 * y_norm)
    turf += tex * (1.8 + 1.4 * y_norm)
    mist = np.exp(-(y_norm / 0.18) ** 2)
    turf = turf * (1.0 - 0.45 * mist) + np.array([10, 14, 24], dtype=np.float32) * (0.45 * mist)
    canvas[HORIZON_Y:] = turf

    # Crisp empty backlit hockey goal post on midground-left (x = 0.404..0.482, base grounded at HORIZON_Y + 46)
    goal_layer = np.zeros_like(canvas)
    gx1, gx2 = int(W * 0.404), int(W * 0.482)
    gy_bot = HORIZON_Y + 46
    gy_top = HORIZON_Y - 46
    bx1, bx2 = gx1 - 24, gx2 - 14
    by_top, by_bot = gy_top + 6, gy_bot - 10

    halo = np.exp(-((x_norm - 0.443) ** 2) / (0.06 ** 2)) * np.exp(
        -((np.linspace(0, 1, H)[:, None, None] - 0.74) ** 2) / (0.06 ** 2)
    )
    canvas += np.array([26, 38, 66], dtype=np.float32) * halo * 0.48

    net = np.zeros((H, W), dtype=np.float32)
    for nx in range(bx1, gx2, 9):
        cv2.line(net, (nx, by_top), (nx + 4, gy_bot), 0.14, 1, cv2.LINE_AA)
    for ny in range(by_top, gy_bot, 9):
        cv2.line(net, (bx1, ny), (gx2 - 6, ny), 0.12, 1, cv2.LINE_AA)
    goal_layer += net[:, :, None] * np.array([135, 160, 205], dtype=np.float32)

    post_col = (175.0, 192.0, 218.0)
    back_col = (95.0, 112.0, 145.0)
    cv2.line(goal_layer, (bx1, by_bot), (bx1, by_top), back_col, 2, cv2.LINE_AA)
    cv2.line(goal_layer, (bx2, by_bot), (bx2, by_top), back_col, 2, cv2.LINE_AA)
    cv2.line(goal_layer, (bx1, by_top), (bx2, by_top), back_col, 2, cv2.LINE_AA)
    cv2.line(goal_layer, (gx1, gy_top), (bx1, by_top), back_col, 2, cv2.LINE_AA)
    cv2.line(goal_layer, (gx2, gy_top), (bx2, by_top), back_col, 2, cv2.LINE_AA)
    cv2.line(goal_layer, (gx1, gy_bot), (gx1, gy_top), post_col, 3, cv2.LINE_AA)
    cv2.line(goal_layer, (gx2, gy_bot), (gx2, gy_top), post_col, 3, cv2.LINE_AA)
    cv2.line(goal_layer, (gx1, gy_top), (gx2, gy_top), post_col, 3, cv2.LINE_AA)
    cv2.rectangle(goal_layer, (bx1, gy_bot - 12), (gx2 - 4, gy_bot), (26, 32, 44), -1)

    canvas = np.clip(canvas + goal_layer * 0.72, 0.0, 255.0)
    canvas = apply_obsidian_left_fade(canvas, x_black=0.22, x_clear=0.45, floor_keep=0.06)
    return add_film_grain(canvas, 33)


def build_udaan() -> np.ndarray:
    """User-uploaded packed night cricket stadium + perpendicular pitch & white crease."""
    canvas = load_cover(UPLOAD_DIR / "media_1796336439691_77201a18.jpg")
    canvas = apply_obsidian_left_fade(canvas, x_black=0.14, x_clear=0.34, floor_keep=0.10)
    return add_film_grain(canvas, 44, strength=1.4)


def build_vijay() -> np.ndarray:
    """User-uploaded Tokyo 2021 wooden canopy stadium + perpendicular terracotta runway."""
    canvas = load_cover(UPLOAD_DIR / "media_1796336433944_48615d6f.jpg")
    canvas = apply_obsidian_left_fade(canvas, x_black=0.14, x_clear=0.34, floor_keep=0.10)
    return add_film_grain(canvas, 55, strength=1.4)


def save_plate(name: str, rgb: np.ndarray) -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    u8 = np.clip(rgb, 0.0, 255.0).astype(np.uint8)
    raw_path = RAW_DIR / f"{name}.png"
    out_path = OUT_DIR / f"{name}.webp"
    pil_img = Image.fromarray(u8, mode="RGB")
    pil_img.save(raw_path, format="PNG")

    best_q = 86
    for q in (88, 84, 80, 76, 72, 68, 62):
        pil_img.save(out_path, format="WEBP", quality=q, method=6)
        size = out_path.stat().st_size
        best_q = q
        if size <= 118 * 1024:
            break
    print(f"Saved {name}: PNG={raw_path.stat().st_size:,}B, WEBP={out_path.stat().st_size:,}B (q={best_q})")


def main() -> None:
    for name, fn in (
        ("00-hero-bg", build_hero),
        ("01-aadi-bg", build_aadi),
        ("02-virasat-bg", build_virasat),
        ("03-udaan-bg", build_udaan),
        ("04-vijay-bg", build_vijay),
    ):
        save_plate(name, fn())


if __name__ == "__main__":
    main()
