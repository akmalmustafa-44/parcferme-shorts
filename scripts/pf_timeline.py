"""Shared timeline resolver for the Parc Fermé pipeline.

Turns data/storyboard.json (beats with target durations + the voiceover line for each beat)
into absolute beat times that both the audio mixer (build_audio.py) and the video
(update_episode.py -> studio/src/data/currentEpisode.json) use, so every whoosh lands on a
cut and every pop lands on a callout.

Resolution order:
  1. audio/voiceover_segments.json (exact per-beat speech times written by make_voiceover.py,
     only trusted if its sha1 matches the current voiceover file)
  2. the voiceover audio itself: words are allocated proportionally (syllable-weighted) and
     each cut is snapped to the nearest detected pause
  3. the storyboard's durationSec values (no voiceover yet)
"""
from __future__ import annotations

import hashlib
import json
import re
import subprocess
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
SR = 48000

VO_OFFSET_SEC = 0.10  # voiceover starts this long after frame 0 (hook visual lands first)
CUT_LEAD_SEC = 0.12  # cut to the next beat this long before its line starts
TAIL_SEC = 0.9  # hold after the last word
CALLOUT_DELAY_SEC = 0.35  # callout appears this long after its beat's cut
FIRST_CALLOUT_SEC = 0.55


def sha1_file(path: Path) -> str:
    h = hashlib.sha1()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_audio(path: Path, sr: int = SR, channels: int = 2) -> np.ndarray:
    """Decode any audio file with ffmpeg to float32 [n, channels]."""
    cmd = [
        "ffmpeg", "-v", "error", "-i", str(path),
        "-f", "f32le", "-acodec", "pcm_f32le", "-ac", str(channels), "-ar", str(sr), "-",
    ]
    raw = subprocess.run(cmd, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, channels).copy()


def syllables(text: str) -> int:
    words = re.findall(r"[A-Za-zÀ-ÿ0-9']+", text)
    total = 0
    for w in words:
        if w.isdigit():
            total += 2 * len(w)
            continue
        groups = re.findall(r"[aeiouyàâäéèêëïîôöùûü]+", w.lower())
        n = len(groups)
        if w.lower().endswith("e") and n > 1 and not w.lower().endswith("le"):
            n -= 1
        total += max(1, n)
    return max(1, total)


def detect_pauses(mono: np.ndarray, sr: int = SR, min_len: float = 0.09) -> tuple[list[tuple[float, float]], float, float]:
    """Return (pauses, speech_start, speech_end) using a 10 ms RMS energy gate."""
    hop = int(sr * 0.01)
    n = len(mono) // hop
    frames = mono[: n * hop].reshape(n, hop)
    rms = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms + 1e-9)
    thresh = max(-45.0, float(db.max()) - 32.0)
    voiced = db > thresh
    idx = np.flatnonzero(voiced)
    if len(idx) == 0:
        return [], 0.0, len(mono) / sr
    start, end = idx[0] * 0.01, (idx[-1] + 1) * 0.01
    pauses: list[tuple[float, float]] = []
    run_start = None
    for i in range(idx[0], idx[-1] + 1):
        if not voiced[i] and run_start is None:
            run_start = i
        elif voiced[i] and run_start is not None:
            if (i - run_start) * 0.01 >= min_len:
                pauses.append((run_start * 0.01, i * 0.01))
            run_start = None
    return pauses, start, end


def _segments_from_file(vo_path: Path, beats: list[dict]) -> list[tuple[float, float]] | None:
    seg_path = vo_path.with_name("voiceover_segments.json")
    if not seg_path.exists():
        return None
    data = json.loads(seg_path.read_text())
    if data.get("sha1") != sha1_file(vo_path):
        print(f"[timeline] ignoring stale {seg_path.name} (voiceover changed)")
        return None
    segs = {int(s["id"]): (float(s["start"]), float(s["end"])) for s in data["segments"]}
    if any(int(b["id"]) not in segs for b in beats):
        return None
    return [segs[int(b["id"])] for b in beats]


def _segments_from_audio(vo_path: Path, beats: list[dict]) -> list[tuple[float, float]]:
    mono = load_audio(vo_path, SR, 1)[:, 0]
    pauses, s0, s1 = detect_pauses(mono)
    weights = np.array([syllables(b.get("voLine", "")) for b in beats], dtype=float)
    bounds = s0 + np.concatenate([[0], np.cumsum(weights)]) / weights.sum() * (s1 - s0)
    mids = [((a + b) / 2, b) for a, b in pauses]  # (pause midpoint, pause end)
    used: set[int] = set()
    for i in range(1, len(bounds) - 1):
        best, best_d = None, 0.6
        for j, (m, _) in enumerate(mids):
            d = abs(m - bounds[i])
            if j not in used and d < best_d and bounds[i - 1] + 0.8 < m:
                best, best_d = j, d
        if best is not None:
            used.add(best)
            bounds[i] = mids[best][1]  # next line starts when the pause ends
    segs = []
    for i in range(len(beats)):
        segs.append((float(bounds[i]), float(bounds[i + 1])))
    return segs


def resolve_timeline(storyboard: dict, vo_path: Path | None) -> dict:
    fps = int(storyboard.get("fps", 60))
    beats = storyboard["beats"]
    source = "storyboard"
    starts: list[float]
    total: float

    segs = None
    if vo_path is not None and vo_path.exists():
        segs = _segments_from_file(vo_path, beats)
        source = "segments" if segs else "audio"
        if segs is None:
            segs = _segments_from_audio(vo_path, beats)

    if segs:
        segs = [(a + VO_OFFSET_SEC, b + VO_OFFSET_SEC) for a, b in segs]
        starts = [0.0]
        for i in range(1, len(beats)):
            starts.append(max(segs[i - 1][1] - 0.02, segs[i][0] - CUT_LEAD_SEC))
        vo_dur = len(load_audio(vo_path, SR, 1)) / SR + VO_OFFSET_SEC  # type: ignore[arg-type]
        total = max(segs[-1][1] + TAIL_SEC, vo_dur + 0.2)
    else:
        starts = list(np.concatenate([[0], np.cumsum([float(b.get("durationSec", 3.0)) for b in beats])])[:-1])
        total = float(sum(float(b.get("durationSec", 3.0)) for b in beats))

    out_beats = []
    total_frames = int(round(total * fps))
    for i, b in enumerate(beats):
        start = float(starts[i])
        end = float(starts[i + 1]) if i + 1 < len(beats) else total
        callout = FIRST_CALLOUT_SEC if i == 0 else start + CALLOUT_DELAY_SEC
        out_beats.append(
            {
                "id": b["id"],
                "start": round(start, 4),
                "end": round(end, 4),
                "calloutSec": round(callout, 4),
                "startFrame": int(round(start * fps)),
                "endFrame": int(round(end * fps)) if i + 1 < len(beats) else total_frames,
                "calloutFrame": int(round(callout * fps)),
            }
        )
    return {
        "fps": fps,
        "source": source,
        "voOffsetSec": VO_OFFSET_SEC if segs else 0.0,
        "totalSec": round(total, 4),
        "durationInFrames": total_frames,
        "beats": out_beats,
    }


def write_timeline(timeline: dict, path: Path | None = None) -> Path:
    path = path or ROOT / "data" / "timeline.json"
    path.write_text(json.dumps(timeline, indent=2) + "\n")
    return path


def describe(timeline: dict, storyboard: dict) -> str:
    lines = [f"timeline source={timeline['source']} total={timeline['totalSec']:.2f}s frames={timeline['durationInFrames']}"]
    last = len(timeline["beats"]) - 1
    for i, (tb, b) in enumerate(zip(timeline["beats"], storyboard["beats"])):
        d = tb["end"] - tb["start"]
        hi = 3.8 + (TAIL_SEC if i == last else 0)  # the last beat also holds the end tail
        flag = "" if 2.3 <= d <= hi else "  <-- outside 2.5-3.5s target"
        lines.append(f"  beat {tb['id']:>2}: {tb['start']:6.2f}-{tb['end']:6.2f} ({d:4.2f}s) {b['cameraPreset']:<19}{flag}")
    return "\n".join(lines)
