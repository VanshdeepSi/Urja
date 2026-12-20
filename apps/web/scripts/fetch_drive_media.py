#!/usr/bin/env python3
"""
Full Google Drive + git-recovered media curator & optimizer for URJA '27.

1. Walks ALL subfolders of the shared URJA Drive folder (up to depth 5) using
   lightweight embeddedfolderview listings (no bulk 2GB zip downloads).
2. Scores thumbnails (Laplacian sharpness, balanced exposure, perceptual aHash
   deduplication) and ingests ALL usable, sharp, non-duplicate Drive photos
   across every category into dual-size EXIF-oriented WebP (-sm <=60KB, -lg <=180KB).
3. Integrates visually-verified recovered URJA '26 archive photos from
   apps/web/raw-recovered/ for sports lacking Drive stills (Cricket, Football,
   Badminton, Volleyball, Chess, Athletics, Fest Nights).
4. Downloads and ffmpeg-transcodes up to 8 highlight video clips across Cricket,
   Powerlifting, Badminton, Volleyball, Basketball, Table Tennis, Neon Night, and TPL
   into 720p stream-ready MP4 (<=8s, <2.5MB, muted + faststart) with .webp posters,
   plus extracts a verified Powerlifting still frame.
5. Emits sequential human review IDs (IMG-001.., VID-001..) in src/data/galleryMedia.ts.
"""

from __future__ import annotations

import concurrent.futures
import glob
import html as html_lib
import io
import os
import re
import shutil
import subprocess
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
VIDEOS_DIR = GALLERY_DIR / "videos"
RECOVERED_DIR = APP_DIR / "raw-recovered" / "apps" / "web" / "public" / "gallery"
MANIFEST_PATH = APP_DIR / "src" / "data" / "galleryMedia.ts"

IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".webp", ".heic", ".avif", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".m4v", ".webm"}
SKIP_EXTS = {
    ".cr2", ".cr3", ".arw", ".dng", ".nef", ".raf", ".rw2", ".orf", ".raw",
    ".mp3", ".wav", ".aac", ".m4a", ".flac", ".ogg",
    ".zip", ".rar", ".7z", ".pdf", ".xlsx", ".xls", ".csv", ".txt", ".docx",
}
SKIP_FOLDER_KEYWORDS = ("interview", "voice recording", "pr desk", "eb reveal", "logo reveal")

MAX_SPONSORS = 6
MAX_DEPTH = 5
MAX_VIDEOS = 8

UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"

# Recovered classics from commit 63bf7e6 (parent of f2f111a) verified visually from recovered_contact.jpg
RECOVERED_CURATED: list[tuple[str, str, str, bool]] = [
    ("urja26-03", "Cricket", "Cricket · Batting at the Crease", False),
    ("urja26-01", "Cricket", "Cricket · Team Walkout", False),
    ("urja26-02", "Cricket", "Cricket · Stance & Guard", True),
    ("urja26-09", "Cricket", "Cricket · Waiting on Delivery", False),
    ("urja26-11", "Football", "Football · Floodlit Corner Kick", False),
    ("urja26-10", "Football", "Football · Night Counter-Attack", False),
    ("urja26-12", "Football", "Football · Pre-Match Huddle", False),
    ("urja26-08", "Badminton", "Badminton · Indoor Doubles Rally", False),
    ("urja26-04", "Badminton", "Badminton · Service Stance", True),
    ("urja26-15", "Volleyball", "Volleyball · Net Block & Crowd", False),
    ("urja26-16", "Volleyball", "Volleyball · Spike & Block", True),
    ("urja26-17", "Chess", "Chess · Opening Moves", False),
    ("urja26-18", "Chess", "Chess · Deep Concentration", False),
    ("urja26-19", "Chess", "Chess · Endgame Study", False),
    ("urja26-23", "Athletics", "Athletics · Long Jump Pit", True),
    ("urja26-22", "Athletics", "Athletics · Synthetic Track Sprint", True),
    ("urja26-25", "Basketball", "Basketball · Court Drive & Scoreboard", False),
    ("urja26-24", "Basketball", "Basketball · Mid-Range Jump Shot", False),
    ("urja26-13", "Fest Nights", "Fest Nights · Live Under Emerald Lights", True),
    ("urja26-14", "Fest Nights", "Fest Nights · Concert Night Stage", True),
]

# Target highlight video folders (folder substring match, normalized category, caption)
TARGET_VIDEO_SLOTS: list[tuple[str, str, str]] = [
    ("Day 1/Cricket", "Cricket", "Cricket · Match Day Highlights"),
    ("Powerlifting/Rakshith", "Powerlifting", "Powerlifting · Heavy Lift Session"),
    ("Day 2/Badminton/Saksham", "Badminton", "Badminton · Indoor Hall Rally"),
    ("Day 2/Volleyball/Shranya", "Volleyball", "Volleyball · Court Rally"),
    ("Day 2/Basketball/Shranya", "Basketball", "Basketball · Outdoor Court Drive"),
    ("Day 2/Table tennis/Saksham", "Table Tennis", "Table Tennis · Fast Exchange"),
    ("NEON LIGHT/Neon light", "Fest Nights", "Fest Nights · Neon Sports Nite"),
    ("TPL", "Cricket", "Cricket · TPL Floodlight Action"),
]


@dataclass
class DriveEntry:
    file_id: str
    name: str
    folder_path: str
    category: str
    is_sponsor: bool = False
    is_video: bool = False


@dataclass
class ScoredCandidate:
    entry: DriveEntry
    score: float
    ahash: int
    width: int
    height: int


def find_ffmpeg() -> Optional[str]:
    direct = shutil.which("ffmpeg")
    if direct:
        return direct
    patterns = [
        str(Path.home() / "AppData/Local/Microsoft/WinGet/Packages/Gyan.FFmpeg*/*/bin/ffmpeg.exe"),
        str(Path.home() / "AppData/Local/Microsoft/WinGet/Links/ffmpeg.exe"),
        r"C:\ProgramData\chocolatey\bin\ffmpeg.exe",
    ]
    for pat in patterns:
        matches = glob.glob(pat)
        if matches:
            return matches[0]
    return None


def http_get(url: str, timeout: int = 25) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def download_drive_binary(file_id: str, dest: Path, max_bytes: int = 75_000_000, timeout: int = 45) -> bool:
    """Download a Drive file supporting confirm=t / HTML confirm token bypass for >25MB media."""
    import http.cookiejar

    cj = http.cookiejar.CookieJar()
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
    opener.addheaders = [("User-Agent", UA)]

    for url in (
        f"https://drive.usercontent.google.com/download?id={file_id}&export=download&confirm=t",
        f"https://drive.google.com/uc?export=download&id={file_id}&confirm=t",
    ):
        try:
            with opener.open(url, timeout=timeout) as resp:
                ctype = (resp.headers.get("Content-Type") or "").lower()
                if "text/html" in ctype:
                    html = resp.read(250_000).decode("utf-8", "ignore")
                    m_uuid = re.search(r'name="uuid"\s+value="([^"]+)"', html)
                    m_confirm = re.search(r'name="confirm"\s+value="([^"]+)"', html)
                    if m_uuid or m_confirm:
                        params = {"id": file_id, "export": "download", "confirm": m_confirm.group(1) if m_confirm else "t"}
                        if m_uuid:
                            params["uuid"] = m_uuid.group(1)
                        dl_url = "https://drive.usercontent.google.com/download?" + urllib.parse.urlencode(params)
                        with opener.open(dl_url, timeout=timeout) as r2:
                            return _stream_to_file(r2, dest, max_bytes)
                    continue
                if _stream_to_file(resp, dest, max_bytes):
                    return True
        except Exception:
            continue
    return False


def _stream_to_file(resp, dest: Path, max_bytes: int) -> bool:
    total = 0
    with open(dest, "wb") as f:
        while True:
            chunk = resp.read(262_144)
            if not chunk:
                break
            total += len(chunk)
            if total > max_bytes:
                dest.unlink(missing_ok=True)
                return False
            f.write(chunk)
    return total > 10_000


def list_drive_folder(folder_id: str) -> tuple[list[tuple[str, str]], list[tuple[str, str]]]:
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
        if title == ".DS_Store":
            continue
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

    # Specific multi-sport classifications visually verified inside URJA/Tiet (RUM045xx..051xx)
    if "urja/tiet" in p:
        m = re.search(r"rum0*(\d+)", filename.lower())
        if m:
            num = int(m.group(1))
            if 4530 <= num <= 4595:
                return "Cricket", False
            if 4596 <= num <= 4645:
                return "Tennis", False
            if 4860 <= num <= 4905:
                return "Basketball", False
            if 4910 <= num <= 4970:
                return "Volleyball", False
            if 4985 <= num <= 5130:
                return "Badminton", False

    # Visually verified Day 1/sports (men's basketball scoreboard + huddle)
    if "day 1/sports" in p:
        return "Basketball", False

    if any(k in p for k in ("cricket", "tpl")):
        return "Cricket", False
    if any(k in p for k in ("football", "soccer", "futsal")):
        return "Football", False
    if any(k in p for k in ("tt coverage", "table tennis", "tt ", "/tt", "tt_")):
        return "Table Tennis", False
    if "powerlifting" in p or "deadlift" in p or "squat" in p or "bench" in p:
        return "Powerlifting", False
    if any(k in p for k in ("basketball", "bball", "untitled folder")):
        return "Basketball", False
    if "badminton" in p:
        return "Badminton", False
    if "volleyball" in p:
        return "Volleyball", False
    if "tennis" in p:
        return "Tennis", False
    if "chess" in p:
        return "Chess", False
    if any(k in p for k in ("esports",)):
        return "Esports", False
    if any(k in p for k in ("mmm", "mid match", "carnival", "kitekraze")):
        return "Mid Match Madness", False
    if any(k in p for k in ("neon", "fufu", "night", "concert", "dj", "opening", "closing", "screening", "prom")):
        return "Fest Nights", False
    if any(k in p for k in ("walkathon", "athletic", "track", "sprint", "relay", "marathon")):
        return "Athletics", False
    return "Campus", False


def crawl_drive_tree() -> tuple[list[DriveEntry], list[DriveEntry], list[DriveEntry]]:
    """Crawl Drive up to MAX_DEPTH returning (photos, sponsors, videos)."""
    frontier: list[tuple[str, str]] = [(ROOT_FOLDER_ID, "")]
    seen_folders = {ROOT_FOLDER_ID}
    photos: list[DriveEntry] = []
    sponsors: list[DriveEntry] = []
    videos: list[DriveEntry] = []

    for depth in range(MAX_DEPTH + 1):
        if not frontier:
            break
        with concurrent.futures.ThreadPoolExecutor(max_workers=10) as pool:
            results = list(pool.map(lambda item: (item[1], list_drive_folder(item[0])), frontier))
        next_frontier: list[tuple[str, str]] = []
        for path, (dirs, files) in results:
            for f_id, f_name in files:
                ext = Path(f_name).suffix.lower()
                if ext in SKIP_EXTS:
                    continue
                cat, is_sp = classify_category(path, f_name)
                if ext in VIDEO_EXTS:
                    videos.append(DriveEntry(f_id, f_name, path or "Root", cat, is_sp, is_video=True))
                elif ext in IMAGE_EXTS or (not ext and not any(t in f_name.lower() for t in ("vid_", "mov_", "audio"))):
                    item = DriveEntry(f_id, f_name, path or "Root", cat, is_sp, is_video=False)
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

    return photos, sponsors, videos


def sample_all_usable_candidates(entries: list[DriveEntry], max_per_folder: int = 18) -> list[DriveEntry]:
    """Spread evenly across EVERY subfolder (higher cap on sport/fest folders so no usable shot is missed)."""
    by_folder: dict[str, list[DriveEntry]] = {}
    for e in entries:
        by_folder.setdefault(e.folder_path, []).append(e)

    picked: list[DriveEntry] = []
    for fpath in sorted(by_folder):
        items = sorted(by_folder[fpath], key=lambda x: x.name.lower())
        # Give high-diversity multi-sport / action folders extra headroom; cap noisy portrait dumps lower
        low_p = fpath.lower()
        cap = 26 if any(k in low_p for k in ("tiet", "sports", "untitled folder", "tt coverage", "neon", "fufu", "esports", "screening")) else (
            8 if any(k in low_p for k in ("walkathon", "opening/dsc", "total media urja(end)/urja/opening", "closing")) else max_per_folder
        )
        if len(items) <= cap:
            picked.extend(items)
        else:
            step = len(items) / cap
            picked.extend(items[int(i * step)] for i in range(cap))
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
        img = ImageOps.exif_transpose(Image.open(io.BytesIO(data)))
    except Exception:
        return None

    w, h = img.size
    if w < 160 or h < 160:
        return None

    gray = np.asarray(img.convert("L"), dtype=np.float32)
    mean_lum = float(gray.mean())
    std_lum = float(gray.std())
    if not entry.is_sponsor:
        # Reject pitch-black night misfires, flat/washed blanks, or corrupted strips
        if mean_lum < 26.0 or mean_lum > 230.0 or std_lum < 20.0:
            return None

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
    if not entry.is_sponsor and sharpness < 18.0:
        return None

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


def dedupe_all_usable(scored: list[ScoredCandidate]) -> list[ScoredCandidate]:
    """Keep ALL sharp, exposure-balanced, non-duplicate Drive photos across all folders."""
    # Sort highest quality first, then deduplicate with slightly tighter threshold per folder vs global
    chosen: list[ScoredCandidate] = []
    chosen_ids: set[str] = set()
    chosen_hashes: list[int] = []
    per_folder_hashes: dict[str, list[int]] = {}
    per_folder_count: dict[str, int] = {}

    # Cap repetitive ceremony/walkathon portrait folders slightly so sport/event diversity shines
    NOISY_PORTRAIT_LIMIT = 8

    for cand in sorted(scored, key=lambda x: x.score, reverse=True):
        if cand.entry.file_id in chosen_ids:
            continue
        fld = cand.entry.folder_path
        low_f = fld.lower()
        is_noisy = any(k in low_f for k in ("opening", "closing", "walkathon/aryan", "digicam"))
        if is_noisy and per_folder_count.get(fld, 0) >= NOISY_PORTRAIT_LIMIT:
            continue

        # Reject near-identical burst photos within same folder (<=8 bits) or globally (<=5 bits)
        if any(hamming(cand.ahash, h) <= 8 for h in per_folder_hashes.get(fld, [])):
            continue
        if any(hamming(cand.ahash, h) <= 5 for h in chosen_hashes):
            continue

        chosen.append(cand)
        chosen_ids.add(cand.entry.file_id)
        chosen_hashes.append(cand.ahash)
        per_folder_hashes.setdefault(fld, []).append(cand.ahash)
        per_folder_count[fld] = per_folder_count.get(fld, 0) + 1

    # Round-robin interleave across categories so Filmstrips & Gallery show visual variety immediately
    by_cat: dict[str, list[ScoredCandidate]] = {}
    for c in chosen:
        by_cat.setdefault(c.entry.category, []).append(c)

    ordered: list[ScoredCandidate] = []
    cats = [
        "Tennis", "Basketball", "Volleyball", "Badminton", "Cricket", "Table Tennis",
        "Esports", "Fest Nights", "Mid Match Madness", "Athletics", "Campus",
    ]
    for c in by_cat:
        if c not in cats:
            cats.append(c)
    idx = 0
    while len(ordered) < len(chosen):
        prog = False
        for c in cats:
            lst = by_cat.get(c, [])
            if idx < len(lst):
                ordered.append(lst[idx])
                prog = True
        if not prog:
            break
        idx += 1
    return ordered


def download_full_image(file_id: str, dest: Path, prefer_original: bool = False) -> Optional[Path]:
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


def nice_caption(category: str, folder_path: str, _name: str) -> str:
    """Return a clean editorial caption without exposing raw Drive/photographer folder names."""
    fp = folder_path.lower()
    if "tiet" in fp:
        return f"{category} · TIET Campus Grounds"
    if "untitled folder" in fp or "day 1/sports" in fp:
        return "Basketball · Outdoor Court Drive"
    if "neon" in fp:
        return "Fest Nights · UV & Neon Light Zone"
    if "fufu" in fp:
        return "Mid Match Madness · Festival Lawn & Games"
    if "esports" in fp:
        return "Esports · Campus LAN & Squads"
    if "screening" in fp:
        return "Fest Nights · Open Air Theatre Screening"
    if "opening" in fp:
        return "Opening & Closing · Inaugural Ceremony"
    if "closing" in fp:
        return "Opening & Closing · Awards & Trophy Presentation"
    if "carnival" in fp:
        return "Mid Match Madness · Carnival Arena Stalls"
    if "tt coverage" in fp:
        return "Table Tennis · Fast Exchange at the Table"
    if "walkathon" in fp:
        return "Campus Life · Morning Walkathon Contingent"
    return f"{category} · URJA ’26 Highlights"


def process_highlight_videos(
    ffmpeg_bin: Optional[str], videos: list[DriveEntry], tmp_dir: Path
) -> tuple[list[dict], Optional[dict]]:
    """Download & transcode up to MAX_VIDEOS highlight MP4s (<2.5MB) + extract 1 Powerlifting still."""
    if not ffmpeg_bin:
        print("[warn] ffmpeg not found — skipping video ingestion.", file=sys.stderr)
        return [], None

    VIDEOS_DIR.mkdir(parents=True, exist_ok=True)
    for old_v in VIDEOS_DIR.glob("*"):
        old_v.unlink()

    vid_records: list[dict] = []
    powerlifting_still: Optional[dict] = None

    def probe_vid_size(v: DriveEntry) -> tuple[int, DriveEntry]:
        req = urllib.request.Request(
            f"https://drive.usercontent.google.com/download?id={v.file_id}&export=download&confirm=t",
            headers={"User-Agent": UA, "Range": "bytes=0-1023"},
        )
        try:
            with urllib.request.urlopen(req, timeout=8) as r:
                cr = r.headers.get("Content-Range", "")
                if "/" in cr:
                    return int(cr.split("/")[-1]), v
                cl = r.headers.get("Content-Length")
                if cl and cl.isdigit():
                    return int(cl), v
        except Exception:
            pass
        return 999_999_999, v

    for slot_i, (folder_match, category, caption) in enumerate(TARGET_VIDEO_SLOTS[:MAX_VIDEOS], start=1):
        pool = [v for v in videos if folder_match.lower() in v.folder_path.lower()]
        if not pool:
            continue
        with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool_ex:
            sized = list(pool_ex.map(probe_vid_size, pool[:8]))
        # Prefer clips between 2MB and 75MB (smallest first so downloads finish fast)
        sized.sort(key=lambda pair: (0 if 2_000_000 <= pair[0] <= 75_000_000 else 1, pair[0]))
        chosen_entry = None
        raw_vid = tmp_dir / f"vid_raw_{slot_i}.bin"
        for sz, cand in sized[:3]:
            if sz > 80_000_000:
                continue
            if download_drive_binary(cand.file_id, raw_vid, max_bytes=82_000_000, timeout=60):
                chosen_entry = cand
                break
        if not chosen_entry or not raw_vid.exists():
            print(f"[warn] could not download sample video for {folder_match}")
            continue

        slug = f"vid-{slot_i:02d}"
        out_mp4 = VIDEOS_DIR / f"{slug}.mp4"
        out_poster_raw = tmp_dir / f"{slug}-poster.png"
        out_poster_webp = VIDEOS_DIR / f"{slug}-poster.webp"

        # Transcode max 8s, max 1280px width (landscape or portrait), even dims, muted + faststart
        transcoded = False
        for crf, max_s in ((25, 8), (28, 7), (31, 6)):
            cmd = [
                ffmpeg_bin, "-y", "-i", str(raw_vid),
                "-t", str(max_s),
                "-vf", "scale='min(1280,iw)':-2:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2",
                "-c:v", "libx264", "-preset", "veryfast", "-crf", str(crf),
                "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-an",
                str(out_mp4),
            ]
            p = subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            if p.returncode == 0 and out_mp4.exists() and out_mp4.stat().st_size <= 2_450_000:
                transcoded = True
                break
        if not transcoded:
            out_mp4.unlink(missing_ok=True)
            raw_vid.unlink(missing_ok=True)
            continue

        # Extract poster frame at t=1.5s (fallback t=0.2s)
        for ts in ("00:00:01.5", "00:00:00.2"):
            subprocess.run(
                [ffmpeg_bin, "-y", "-ss", ts, "-i", str(out_mp4), "-vframes", "1", str(out_poster_raw)],
                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
            )
            if out_poster_raw.exists() and out_poster_raw.stat().st_size > 2000:
                break
        if not out_poster_raw.exists():
            out_mp4.unlink(missing_ok=True)
            raw_vid.unlink(missing_ok=True)
            continue

        p_img = ImageOps.exif_transpose(Image.open(out_poster_raw))
        pw, ph, p_bytes = save_webp_sized(p_img, out_poster_webp, max_w=960, quality=80, max_bytes=95_000)

        # Also extract 1 verified still from Powerlifting video so #campus Powerlifting has authentic imagery
        if category == "Powerlifting" and powerlifting_still is None:
            sm_w, sm_h, sm_b = save_webp_sized(p_img, GALLERY_DIR / "powerlifting-01-sm.webp", max_w=640, quality=80, max_bytes=60_000)
            lg_w, lg_h, lg_b = save_webp_sized(p_img, GALLERY_DIR / "powerlifting-01-lg.webp", max_w=1600, quality=84, max_bytes=180_000)
            powerlifting_still = {
                "slug": "powerlifting-01",
                "category": "Powerlifting",
                "folder": chosen_entry.folder_path,
                "caption": "Powerlifting · Bench & Barbell Session",
                "origin": "video-frame",
                "name": Path(chosen_entry.name).stem,
                "sm": "/gallery/powerlifting-01-sm.webp",
                "lg": "/gallery/powerlifting-01-lg.webp",
                "width": lg_w,
                "height": lg_h,
                "smWidth": sm_w,
                "smHeight": sm_h,
                "tall": lg_h > lg_w,
                "smKB": round(sm_b / 1024, 1),
                "lgKB": round(lg_b / 1024, 1),
            }

        raw_vid.unlink(missing_ok=True)
        out_poster_raw.unlink(missing_ok=True)

        vid_records.append({
            "mediaId": f"VID-{len(vid_records) + 1:03d}",
            "slug": slug,
            "category": category,
            "caption": caption,
            "src": f"/gallery/videos/{slug}.mp4",
            "poster": f"/gallery/videos/{slug}-poster.webp",
            "width": pw,
            "height": ph,
            "tall": ph > pw,
            "sizeKB": round(out_mp4.stat().st_size / 1024, 1),
            "posterKB": round(p_bytes / 1024, 1),
            "sourceFolder": chosen_entry.folder_path,
        })
        print(f"      + {vid_records[-1]['mediaId']} ({category}) {out_mp4.name} {vid_records[-1]['sizeKB']} KB")

    return vid_records, powerlifting_still


def main() -> int:
    ffmpeg_bin = find_ffmpeg()
    print(f"[1/6] Crawling shared Drive tree (depth <= {MAX_DEPTH}); ffmpeg={'OK' if ffmpeg_bin else 'MISSING'}...")
    photo_entries, sponsor_entries, video_entries = crawl_drive_tree()

    folder_img_counts: dict[str, int] = {}
    folder_vid_counts: dict[str, int] = {}
    for p in photo_entries:
        folder_img_counts[p.folder_path] = folder_img_counts.get(p.folder_path, 0) + 1
    for v in video_entries:
        folder_vid_counts[v.folder_path] = folder_vid_counts.get(v.folder_path, 0) + 1
    print(f"      Found {len(photo_entries)} photos ({len(folder_img_counts)} dirs), {len(video_entries)} videos ({len(folder_vid_counts)} dirs), {len(sponsor_entries)} sponsors.")

    candidates = sample_all_usable_candidates(photo_entries, max_per_folder=16)
    sponsor_candidates = sample_all_usable_candidates(sponsor_entries, max_per_folder=6)[:16]
    print(f"[2/6] Scoring {len(candidates)} candidate photo thumbnails + {len(sponsor_candidates)} sponsors...")

    scored_photos: list[ScoredCandidate] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=14) as pool:
        for res in pool.map(score_thumbnail, candidates):
            if res is not None:
                scored_photos.append(res)

    scored_sponsors: list[ScoredCandidate] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        for res in pool.map(score_thumbnail, sponsor_candidates):
            if res is not None:
                scored_sponsors.append(res)

    winners = dedupe_all_usable(scored_photos)
    sponsor_winners: list[ScoredCandidate] = []
    sp_hashes: list[int] = []
    for sp in sorted(scored_sponsors, key=lambda x: x.score, reverse=True):
        if len(sponsor_winners) >= MAX_SPONSORS:
            break
        if any(hamming(sp.ahash, h) <= 4 for h in sp_hashes):
            continue
        sponsor_winners.append(sp)
        sp_hashes.append(sp.ahash)

    print(f"[3/6] Kept ALL {len(winners)} usable unique Drive photos + {len(sponsor_winners)} sponsors.")

    GALLERY_DIR.mkdir(parents=True, exist_ok=True)
    for old in GALLERY_DIR.glob("*.webp"):
        old.unlink()

    tmp_dir = Path(tempfile.mkdtemp(prefix="urja_drive_raw_"))
    records: list[dict] = []
    sponsor_records: list[dict] = []
    vid_records: list[dict] = []

    try:
        def process_one(idx: int, cand: ScoredCandidate, prefix: str, alpha: bool = False) -> Optional[dict]:
            raw_path = tmp_dir / f"{prefix}-{idx:03d}.bin"
            got = download_drive_binary(cand.entry.file_id, raw_path, max_bytes=25_000_000, timeout=30) if alpha else download_full_image(cand.entry.file_id, raw_path, prefer_original=False)
            if not got:
                return None
            try:
                img = ImageOps.exif_transpose(Image.open(raw_path))
            except Exception:
                return None
            if not alpha and max(img.size) < 420:
                return None
            slug = f"{prefix}-{idx:03d}"
            sm_path = GALLERY_DIR / f"{slug}-sm.webp"
            lg_path = GALLERY_DIR / f"{slug}-lg.webp"
            sm_w, sm_h, sm_bytes = save_webp_sized(img, sm_path, max_w=640, quality=78, max_bytes=60_000, alpha=alpha)
            lg_w, lg_h, lg_bytes = save_webp_sized(img, lg_path, max_w=1600, quality=82, max_bytes=180_000, alpha=alpha)
            return {
                "slug": slug,
                "category": cand.entry.category,
                "folder": cand.entry.folder_path,
                "origin": "drive",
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

        print("[4/6] Downloading full-res Drive winners & converting to dual WebP...")
        with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
            for rec in pool.map(lambda p: process_one(p[0], p[1], "drive", False), enumerate(winners, start=1)):
                if rec:
                    records.append(rec)

        with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
            for rec in pool.map(lambda p: process_one(p[0], p[1], "sponsor", True), enumerate(sponsor_winners, start=1)):
                if rec:
                    sponsor_records.append(rec)

        print("[5/6] Integrating verified recovered URJA '26 sport stills & transcoding highlight videos...")
        rec_added: list[dict] = []
        if RECOVERED_DIR.exists():
            for base, cat, cap, _is_tall in RECOVERED_CURATED:
                src_lg = RECOVERED_DIR / f"{base}-lg.webp"
                src_sm = RECOVERED_DIR / f"{base}-sm.webp"
                if not src_lg.exists() and not src_sm.exists():
                    continue
                img = ImageOps.exif_transpose(Image.open(src_lg if src_lg.exists() else src_sm))
                slug = f"rec-{base}"
                sm_w, sm_h, sm_b = save_webp_sized(img, GALLERY_DIR / f"{slug}-sm.webp", max_w=640, quality=80, max_bytes=60_000)
                lg_w, lg_h, lg_b = save_webp_sized(img, GALLERY_DIR / f"{slug}-lg.webp", max_w=1600, quality=84, max_bytes=180_000)
                rec_added.append({
                    "slug": slug,
                    "category": cat,
                    "folder": f"raw-recovered/{base}",
                    "origin": "git-recovered",
                    "caption": cap,
                    "name": base,
                    "sm": f"/gallery/{slug}-sm.webp",
                    "lg": f"/gallery/{slug}-lg.webp",
                    "width": lg_w,
                    "height": lg_h,
                    "smWidth": sm_w,
                    "smHeight": sm_h,
                    "tall": lg_h > lg_w,
                    "smKB": round(sm_b / 1024, 1),
                    "lgKB": round(lg_b / 1024, 1),
                })

        vid_records, pl_still = process_highlight_videos(ffmpeg_bin, video_entries, tmp_dir)

        # Put recovered sports stills near the front mixed with Drive photos, plus Powerlifting video frame if generated
        merged: list[dict] = []
        if pl_still:
            merged.append(pl_still)
        max_len = max(len(rec_added), len(records))
        for i in range(max_len):
            if i < len(rec_added):
                merged.append(rec_added[i])
            if i < len(records):
                merged.append(records[i])
        records = merged
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)

    if not records:
        print("[error] Zero images converted!", file=sys.stderr)
        return 1

    print(f"[6/6] Writing manifest {MANIFEST_PATH.relative_to(APP_DIR)} ({len(records)} images, {len(vid_records)} videos, {len(sponsor_records)} sponsors)...")
    MANIFEST_PATH.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "// Auto-generated by scripts/fetch_drive_media.py from the shared URJA Drive archive + verified URJA '26 archive.",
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
        "  | 'Tennis'",
        "  | 'Chess'",
        "  | 'Esports'",
        "  | 'Campus'",
        "",
        "export type MediaOrigin = 'drive' | 'git-recovered' | 'video-frame'",
        "",
        "export interface GalleryPhoto {",
        "  id: number",
        "  mediaId: string",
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
        "  origin: MediaOrigin",
        "}",
        "",
        "export interface GalleryVideo {",
        "  id: number",
        "  mediaId: string",
        "  slug: string",
        "  category: GalleryCategory",
        "  caption: string",
        "  src: string",
        "  poster: string",
        "  width: number",
        "  height: number",
        "  tall: boolean",
        "  sizeKB: number",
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
        mid = f"IMG-{i:03d}"
        lines.append(
            f"  {{ id: {i}, mediaId: '{mid}', slug: '{r['slug']}', category: '{r['category']}', caption: '{cap}', alt: '{alt}', "
            f"sm: '{r['sm']}', lg: '{r['lg']}', width: {r['width']}, height: {r['height']}, "
            f"smWidth: {r['smWidth']}, smHeight: {r['smHeight']}, tall: {'true' if r['tall'] else 'false'}, "
            f"sourceFolder: '{fld}', origin: '{r['origin']}' }},"
        )
    lines.append("]")
    lines.append("")
    lines.append("export const DRIVE_VIDEOS: readonly GalleryVideo[] = [")
    for i, v in enumerate(vid_records, start=1):
        cap = v["caption"].replace("'", "\\'")
        fld = v["sourceFolder"].replace("'", "\\'")
        lines.append(
            f"  {{ id: {i}, mediaId: '{v['mediaId']}', slug: '{v['slug']}', category: '{v['category']}', caption: '{cap}', "
            f"src: '{v['src']}', poster: '{v['poster']}', width: {v['width']}, height: {v['height']}, "
            f"tall: {'true' if v['tall'] else 'false'}, sizeKB: {v['sizeKB']}, sourceFolder: '{fld}' }},"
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

    counts: dict[str, int] = {}
    for r in records:
        counts[r["category"]] = counts.get(r["category"], 0) + 1
    print("Gallery photo counts by category:", counts)
    print("Gallery videos:", [(v["mediaId"], v["category"], v["sizeKB"]) for v in vid_records])
    print("Drive images ingested per subfolder:")
    by_fld: dict[str, int] = {}
    for r in records:
        if r["origin"] == "drive":
            by_fld[r["folder"]] = by_fld.get(r["folder"], 0) + 1
    for fld in sorted(by_fld):
        print(f"  {fld}: {by_fld[fld]}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
