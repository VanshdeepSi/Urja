#!/usr/bin/env python3
"""
Selective Google Drive image curator & dual-WebP optimizer for URJA '27.

Walks the shared URJA Drive folder via lightweight embeddedfolderview listings,
skips all video/RAW/audio files, scores ~4-6 candidates per subfolder from
400px thumbnails (Laplacian sharpness, balanced exposure, ahash deduplication),
downloads ONLY the top ~38-45 winners + up to 6 sponsor logos, converts them to
EXIF-oriented metadata-stripped -sm.webp (<=60KB) and -lg.webp (<=180KB),
writes src/data/galleryMedia.ts, and removes temporary raw downloads.
"""

from __future__ import annotations

import concurrent.futures
import html as html_lib
import io
import os
import re
import shutil
import sys
import tempfile
import urllib.parse
import urllib.request
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

import numpy as np
from PIL import Image, ImageOps

ROOT_FOLDER_ID = "190tMYDVWC6rtVy9Pn16gSXQ8C-qQ552z"
APP_DIR = Path(__file__).resolve().parent.parent
GALLERY_DIR = APP_DIR / "public" / "gallery"
MANIFEST_PATH = APP_DIR / "src" / "data" / "galleryMedia.ts"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".avif", ".bmp"}
SKIP_EXTS = {
    ".mp4", ".mov", ".avi", ".mkv", ".m4v", ".webm", ".3gp",
    ".cr2", ".cr3", ".arw", ".dng", ".nef", ".raf", ".rw2", ".orf", ".raw",
    ".mp3", ".wav", ".aac", ".m4a", ".flac", ".ogg",
    ".zip", ".rar", ".7z", ".pdf", ".xlsx", ".xls", ".csv", ".txt", ".docx",
}
SKIP_FOLDER_KEYWORDS = ("interview", "voice recording", "pr desk", "eb reveal", "logo reveal")

TARGET_GALLERY_COUNT = 40
MAX_SPONSORS = 6
MAX_DEPTH = 3

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"


@dataclass
class DriveEntry:
    file_id: str
    name: str
    folder_path: str
    category: str
    is_sponsor: bool = False


@dataclass
class ScoredCandidate:
    entry: DriveEntry
    score: float
    ahash: int
    width: int
    height: int


def http_get(url: str, timeout: int = 25) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def list_drive_folder(folder_id: str) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
    """Return (subfolders, files) as lists of (id, name)."""
    url = f"https://drive.google.com/embeddedfolderview?id={folder_id}#list"
    try:
        raw = http_get(url, timeout=20).decode("utf-8", "ignore")
    except Exception as exc:
        print(f"[warn] failed listing folder {folder_id}: {exc}", file=sys.stderr)
        return [], []

    blocks = re.findall(r'id="entry-([^"]+)"[^>]*>(.*?)</a>', raw, re.S)
    dirs: list[tuple[str, str]] = []
    files: list[tuple[str, str]] = []
    for eid, body in blocks:
        m = re.search(r'class="flip-entry-title">([^<]+)</div>', body)
        if not m:
            continue
        title = html_lib.unescape(m.group(1)).strip()
        if "/drive/folders/" in body:
            dirs.append((eid, title))
        else:
            files.append((eid, title))
    return dirs, files


def classify_category(folder_path: str, filename: str) -> tuple[str, bool]:
    """Infer normalized festival category & whether item is a sponsor logo."""
    p = f"{folder_path} {filename}".lower()
    if "sponsor" in p:
        return "Sponsors", True
    if any(k in p for k in ("cricket", "tpl")):
        return "Cricket", False
    if any(k in p for k in ("football", "soccer", "futsal")):
        return "Football", False
    if any(k in p for k in ("tt coverage", "table tennis", "tt ", "/tt", "tt_")):
        return "Table Tennis", False
    if "powerlifting" in p or "deadlift" in p or "squat" in p or "bench" in p:
        return "Powerlifting", False
    if any(k in p for k in ("basketball", "bball")):
        return "Basketball", False
    if "badminton" in p:
        return "Badminton", False
    if "volleyball" in p:
        return "Volleyball", False
    if "chess" in p:
        return "Chess", False
    if any(k in p for k in ("mmm", "mid match", "carnival", "kitekraze")):
        return "Mid Match Madness", False
    if any(k in p for k in ("neon", "fufu", "night", "concert", "dj", "opening", "closing", "prom")):
        return "Fest Nights", False
    if any(k in p for k in ("walkathon", "athletic", "track", "sprint", "relay", "marathon")):
        return "Athletics", False
    return "Campus", False


def is_allowed_image_name(name: str) -> bool:
    ext = Path(name).suffix.lower()
    if ext in SKIP_EXTS:
        return False
    if ext in IMAGE_EXTS:
        return True
    # Drive sometimes omits extensions on exported PNGs/JPEGs; allow extensionless only if not obviously video
    if not ext and not any(tok in name.lower() for tok in ("vid_", "mov_", "audio", "voice", "screenrecording")):
        return True
    return False


def crawl_drive_tree() -> tuple[list[DriveEntry], list[DriveEntry]]:
    """Concurrent breadth-first traversal up to MAX_DEPTH without downloading files."""
    frontier: list[tuple[str, str]] = [(ROOT_FOLDER_ID, "")]
    seen_folders = {ROOT_FOLDER_ID}
    photos: list[DriveEntry] = []
    sponsors: list[DriveEntry] = []

    for depth in range(MAX_DEPTH + 1):
        if not frontier:
            break
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
            results = list(pool.map(lambda item: (item[1], list_drive_folder(item[0])), frontier))
        next_frontier: list[tuple[str, str]] = []
        for path, (dirs, files) in results:
            for f_id, f_name in files:
                if not is_allowed_image_name(f_name):
                    continue
                cat, is_sp = classify_category(path, f_name)
                item = DriveEntry(file_id=f_id, name=f_name, folder_path=path or "Root", category=cat, is_sponsor=is_sp)
                if is_sp:
                    sponsors.append(item)
                else:
                    photos.append(item)
            if depth >= MAX_DEPTH:
                continue
            for d_id, d_name in dirs:
                if d_id in seen_folders:
                    continue
                lower = d_name.lower().strip()
                if any(k in lower for k in SKIP_FOLDER_KEYWORDS):
                    continue
                seen_folders.add(d_id)
                sub_path = f"{path}/{d_name}" if path else d_name
                next_frontier.append((d_id, sub_path))
        frontier = next_frontier

    return photos, sponsors


def sample_candidates_per_folder(entries: list[DriveEntry], max_per_folder: int = 6, max_total: int = 160) -> list[DriveEntry]:
    """Pick evenly spaced candidates from each folder so every sport/night is represented."""
    by_folder: dict[str, list[DriveEntry]] = {}
    for e in entries:
        by_folder.setdefault(e.folder_path, []).append(e)

    picked: list[DriveEntry] = []
    folder_lists = []
    for fpath in sorted(by_folder.keys()):
        items = sorted(by_folder[fpath], key=lambda x: x.name.lower())
        if len(items) <= max_per_folder:
            folder_lists.append(items)
        else:
            step = len(items) / max_per_folder
            folder_lists.append([items[int(i * step)] for i in range(max_per_folder)])

    # Interleave across folders so diverse categories stay near the front up to max_total
    idx = 0
    while len(picked) < max_total:
        added = False
        for fl in folder_lists:
            if idx < len(fl):
                picked.append(fl[idx])
                added = True
                if len(picked) >= max_total:
                    break
        if not added:
            break
        idx += 1
    return picked


def compute_ahash(gray: np.ndarray) -> int:
    small = Image.fromarray(gray).resize((8, 8), Image.Resampling.BILINEAR)
    arr = np.asarray(small, dtype=np.float32)
    mean = float(arr.mean())
    bits = (arr > mean).flatten()
    h = 0
    for b in bits:
        h = (h << 1) | int(bool(b))
    return h


def hamming(a: int, b: int) -> int:
    return (a ^ b).bit_count()


def score_thumbnail(entry: DriveEntry) -> Optional[ScoredCandidate]:
    url = f"https://drive.google.com/thumbnail?id={entry.file_id}&sz=w400"
    try:
        data = http_get(url, timeout=18)
        img = Image.open(io.BytesIO(data))
        img = ImageOps.exif_transpose(img)
    except Exception:
        return None

    w, h = img.size
    if w < 140 or h < 140:
        return None

    gray = np.asarray(img.convert("L"), dtype=np.float32)
    mean_lum = float(gray.mean())
    std_lum = float(gray.std())
    if not entry.is_sponsor:
        # Reject pitch-black night misfires or blown-out frames
        if mean_lum < 26.0 or mean_lum > 234.0 or std_lum < 18.0:
            return None

    # Center-weighted Laplacian sharpness variance
    ch0, ch1 = h // 8, h - h // 8
    cw0, cw1 = w // 8, w - w // 8
    crop = gray[ch0:ch1, cw0:cw1]
    lap = (
        -4.0 * crop[1:-1, 1:-1]
        + crop[:-2, 1:-1]
        + crop[2:, 1:-1]
        + crop[1:-1, :-2]
        + crop[1:-1, 2:]
    )
    sharpness = float(np.var(lap))
    # Exposure balance bonus centered ~95-145 with healthy contrast
    lum_score = max(0.0, 1.0 - abs(mean_lum - 115.0) / 135.0)
    contrast_score = min(1.5, std_lum / 48.0)
    landscape_bonus = 1.15 if w >= h else 0.92
    total_score = np.log1p(sharpness) * (0.65 + 0.35 * lum_score) * (0.75 + 0.25 * contrast_score) * landscape_bonus

    return ScoredCandidate(
        entry=entry,
        score=float(total_score),
        ahash=compute_ahash(gray.astype(np.uint8)),
        width=w,
        height=h,
    )


def select_diverse_winners(scored: list[ScoredCandidate], target: int) -> list[ScoredCandidate]:
    """Select balanced, deduplicated winners across all categories."""
    by_cat: dict[str, list[ScoredCandidate]] = {}
    for c in sorted(scored, key=lambda x: x.score, reverse=True):
        by_cat.setdefault(c.entry.category, []).append(c)

    chosen: list[ScoredCandidate] = []
    chosen_ids: set[str] = set()
    chosen_hashes: list[int] = []

    def try_add(cand: ScoredCandidate) -> bool:
        if cand.entry.file_id in chosen_ids:
            return False
        if any(hamming(cand.ahash, h) <= 6 for h in chosen_hashes):
            return False
        chosen.append(cand)
        chosen_ids.add(cand.entry.file_id)
        chosen_hashes.append(cand.ahash)
        return True

    # Pass 1: round-robin up to 4 per sport/event category
    cat_order = [
        "Cricket", "Football", "Table Tennis", "Powerlifting",
        "Mid Match Madness", "Fest Nights", "Athletics", "Basketball",
        "Badminton", "Volleyball", "Chess", "Campus",
    ]
    for _ in range(4):
        for cat in cat_order:
            for cand in by_cat.get(cat, []):
                if try_add(cand):
                    break
            if len(chosen) >= target:
                return chosen

    # Pass 2: fill remaining slots by highest global score
    for cand in sorted(scored, key=lambda x: x.score, reverse=True):
        if len(chosen) >= target:
            break
        try_add(cand)

    return chosen


def download_full_image(file_id: str, dest: Path, prefer_original: bool = False) -> Optional[Path]:
    """Download high-res image for a selected winner (1800px Drive image first; original uc fallback/alpha logos)."""
    urls = (
        [f"https://drive.google.com/uc?export=download&id={file_id}", f"https://drive.google.com/thumbnail?id={file_id}&sz=w1800"]
        if prefer_original
        else [f"https://drive.google.com/thumbnail?id={file_id}&sz=w1800", f"https://drive.google.com/uc?export=download&id={file_id}"]
    )
    for url in urls:
        try:
            data = http_get(url, timeout=22)
            if len(data) < 2048:
                continue
            img = Image.open(io.BytesIO(data))
            img.verify()
            dest.write_bytes(data)
            return dest
        except Exception:
            continue
    return None


def save_webp_sized(img: Image.Image, out_path: Path, max_w: int, quality: int, max_bytes: int, alpha: bool = False) -> tuple[int, int, int]:
    work = img.copy()
    if work.width > max_w:
        new_h = max(1, round(work.height * (max_w / work.width)))
        work = work.resize((max_w, new_h), Image.Resampling.LANCZOS)
    if alpha and work.mode in ("RGBA", "LA", "P"):
        work = work.convert("RGBA")
    elif work.mode != "RGB":
        work = work.convert("RGB")

    q = quality
    best_bytes = b""
    while q >= 38:
        buf = io.BytesIO()
        work.save(buf, format="WEBP", quality=q, method=6)
        raw = buf.getvalue()
        best_bytes = raw
        if len(raw) <= max_bytes:
            break
        q -= 6
    if len(best_bytes) > max_bytes:
        work = work.resize((max(320, round(work.width * 0.85)), max(240, round(work.height * 0.85))), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        work.save(buf, format="WEBP", quality=max(48, q), method=6)
        best_bytes = buf.getvalue()
    out_path.write_bytes(best_bytes)
    return work.width, work.height, len(best_bytes)


def nice_caption(category: str, folder_path: str, name: str) -> str:
    stem = Path(name).stem.replace("_", " ").replace("-", " ")
    stem = re.sub(r"\b(IMG|DSC|DSCF|PXL|MVIMG)\s*\d+\b", "", stem, flags=re.I).strip()
    leaf = folder_path.split("/")[-1].strip()
    if len(stem) >= 6 and not stem.isdigit():
        return f"{category} · {stem[:42]}"
    if leaf and leaf.lower() != category.lower():
        return f"{category} · {leaf}"
    return f"{category} at URJA ’26"


def main() -> int:
    print("[1/5] Crawling shared Drive folders (listing only, skipping videos/RAW/audio)...")
    photo_entries, sponsor_entries = crawl_drive_tree()
    print(f"      Found {len(photo_entries)} image entries and {len(sponsor_entries)} sponsor entries.")
    if not photo_entries:
        print("[error] No image entries found from Google Drive.", file=sys.stderr)
        return 1

    candidates = sample_candidates_per_folder(photo_entries, max_per_folder=6, max_total=150)
    sponsor_candidates = sample_candidates_per_folder(sponsor_entries, max_per_folder=4, max_total=12)
    print(f"[2/5] Scoring {len(candidates)} photo thumbnails + {len(sponsor_candidates)} sponsor thumbnails...")

    scored_photos: list[ScoredCandidate] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=12) as pool:
        for res in pool.map(score_thumbnail, candidates):
            if res is not None:
                scored_photos.append(res)

    scored_sponsors: list[ScoredCandidate] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for res in pool.map(score_thumbnail, sponsor_candidates):
            if res is not None:
                scored_sponsors.append(res)

    winners = select_diverse_winners(scored_photos, TARGET_GALLERY_COUNT)
    sponsor_winners: list[ScoredCandidate] = []
    sp_hashes: list[int] = []
    for sp in sorted(scored_sponsors, key=lambda x: x.score, reverse=True):
        if len(sponsor_winners) >= MAX_SPONSORS:
            break
        if any(hamming(sp.ahash, h) <= 4 for h in sp_hashes):
            continue
        sponsor_winners.append(sp)
        sp_hashes.append(sp.ahash)

    print(f"[3/5] Selected {len(winners)} gallery winners + {len(sponsor_winners)} sponsor assets.")

    GALLERY_DIR.mkdir(parents=True, exist_ok=True)
    # Remove old urja26-* / old placeholder assets cleanly after we verify downloads succeed
    tmp_dir = Path(tempfile.mkdtemp(prefix="urja_drive_raw_"))
    records: list[dict] = []
    sponsor_records: list[dict] = []

    try:
        def process_one(idx: int, cand: ScoredCandidate, prefix: str, alpha: bool = False) -> Optional[dict]:
            raw_path = tmp_dir / f"{prefix}-{idx:02d}.bin"
            got = download_full_image(cand.entry.file_id, raw_path, prefer_original=alpha)
            if not got:
                return None
            img = ImageOps.exif_transpose(Image.open(raw_path))
            if not alpha and max(img.size) < 400:
                return None
            slug = f"{prefix}-{idx:02d}"
            sm_path = GALLERY_DIR / f"{slug}-sm.webp"
            lg_path = GALLERY_DIR / f"{slug}-lg.webp"
            sm_w, sm_h, sm_bytes = save_webp_sized(img, sm_path, max_w=640, quality=78, max_bytes=60_000, alpha=alpha)
            lg_w, lg_h, lg_bytes = save_webp_sized(img, lg_path, max_w=1600, quality=82, max_bytes=180_000, alpha=alpha)
            return {
                "slug": slug,
                "category": cand.entry.category,
                "folder": cand.entry.folder_path,
                "caption": nice_caption(cand.entry.category, cand.entry.folder_path, cand.entry.name),
                "name": Path(cand.entry.name).stem,
                "sm": f"/gallery/{slug}-sm.webp",
                "lg": f"/gallery/{slug}-lg.webp",
                "width": lg_w,
                "height": lg_h,
                "smWidth": sm_w,
                "smHeight": sm_h,
                "tall": lg_h > lg_w,
                "smKB": round(sm_bytes / 1024, 1),
                "lgKB": round(lg_bytes / 1024, 1),
            }

        # Clean existing WebPs in GALLERY_DIR before writing curated set
        for old in GALLERY_DIR.glob("*.webp"):
            old.unlink()

        print("[4/5] Downloading selected full-res photos & converting to dual-size WebP...")
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
            futs = [pool.submit(process_one, i + 1, c, "drive", False) for i, c in enumerate(winners)]
            for fut in futs:
                rec = fut.result()
                if rec:
                    records.append(rec)

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            sfuts = [pool.submit(process_one, i + 1, c, "sponsor", True) for i, c in enumerate(sponsor_winners)]
            for fut in sfuts:
                rec = fut.result()
                if rec:
                    sponsor_records.append(rec)
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)

    if not records:
        print("[error] Zero images converted!", file=sys.stderr)
        return 1

    print(f"[5/5] Writing manifest {MANIFEST_PATH.relative_to(APP_DIR)} ({len(records)} gallery, {len(sponsor_records)} sponsors)...")
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "// Auto-generated by scripts/fetch_drive_media.py from the curated URJA Google Drive archive.",
        "export type GalleryCategory =",
        "  | 'Cricket'",
        "  | 'Football'",
        "  | 'Table Tennis'",
        "  | 'Powerlifting'",
        "  | 'Mid Match Madness'",
        "  | 'Fest Nights'",
        "  | 'Athletics'",
        "  | 'Basketball'",
        "  | 'Badminton'",
        "  | 'Volleyball'",
        "  | 'Chess'",
        "  | 'Campus'",
        "",
        "export interface GalleryPhoto {",
        "  id: number",
        "  slug: string",
        "  category: GalleryCategory",
        "  caption: string",
        "  alt: string",
        "  sm: string",
        "  lg: string",
        "  width: number",
        "  height: number",
        "  smWidth: number",
        "  smHeight: number",
        "  tall: boolean",
        "  sourceFolder: string",
        "}",
        "",
        "export interface SponsorLogo {",
        "  id: string",
        "  name: string",
        "  src: string",
        "  width: number",
        "  height: number",
        "}",
        "",
        "export const DRIVE_GALLERY: readonly GalleryPhoto[] = [",
    ]
    for i, r in enumerate(records, start=1):
        cap = r["caption"].replace("'", "\\'")
        alt = f"{r['category']} — {cap}"
        fld = r["folder"].replace("'", "\\'")
        lines.append(
            f"  {{ id: {i}, slug: '{r['slug']}', category: '{r['category']}', caption: '{cap}', alt: '{alt}', "
            f"sm: '{r['sm']}', lg: '{r['lg']}', width: {r['width']}, height: {r['height']}, "
            f"smWidth: {r['smWidth']}, smHeight: {r['smHeight']}, tall: {'true' if r['tall'] else 'false'}, sourceFolder: '{fld}' }},"
        )
    lines.append("]")
    lines.append("")
    lines.append("export const SPONSOR_LOGOS: readonly SponsorLogo[] = [")
    for i, s in enumerate(sponsor_records, start=1):
        nm = re.sub(r"[^A-Za-z0-9 &+-]+", " ", s["name"]).strip() or f"Partner {i}"
        lines.append(
            f"  {{ id: 'sponsor-{i:02d}', name: '{nm}', src: '{s['sm']}', width: {s['smWidth']}, height: {s['smHeight']} }},"
        )
    lines.append("]")
    lines.append("")
    MANIFEST_PATH.write_text("\n".join(lines), encoding="utf-8")

    # Summary by category
    counts: dict[str, int] = {}
    for r in records:
        counts[r["category"]] = counts.get(r["category"], 0) + 1
    print("Category summary:", counts)
    print(f"Sponsors converted: {len(sponsor_records)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
