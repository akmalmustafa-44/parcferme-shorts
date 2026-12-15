#!/usr/bin/env python3
"""Import a voiceover generated elsewhere (the ElevenLabs MCP connector) into the pipeline.

The ElevenLabs MCP tools return an MP3 plus word-level timestamps instead of writing files, so
this script turns them into what the rest of the pipeline expects:

  audio/voiceover.mp3            48 kHz mono, pause-tightened so the read is <= --max-sec
  audio/voiceover_segments.json  exact per-beat speech times (sha1-locked to the MP3)

Words are matched to beats by count: each beat's voLine is split on whitespace, which is how
ElevenLabs tokenises words too ("...but" and "Fermé!" stay one word). Dead air between lines is
tightened (every silence longer than --max-pause is shortened to it; the speech itself is
untouched). If the read is still longer than --max-sec, the pause limit steps down to --min-pause.
The voice is never time-stretched by default: even a 2% rubberband stretch audibly brightens and
thins it (episode 2 measured +4.5% spectral centroid and spurious high pitch), so --max-tempo is
1.0 and a read that still runs long is kept as is, with a warning. Every timestamp is remapped.

    .venv/bin/python scripts/import_voiceover.py --audio take.mp3 --words audio/voiceover_words.json

--words takes either a JSON list or {"words": [...]}, where each word is ["text", start, end] or
{"text": ..., "start": ..., "end": ...} (the MCP's own format).
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pf_timeline import sha1_file  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]


def load_words(path: Path) -> tuple[list[tuple[str, float, float]], dict]:
    data = json.loads(path.read_text())
    meta = data if isinstance(data, dict) else {}
    raw = data["words"] if isinstance(data, dict) else data
    words = []
    for w in raw:
        if isinstance(w, dict):
            if w.get("type", "word") != "word":
                continue
            words.append((str(w["text"]), float(w["start"]), float(w["end"])))
        else:
            words.append((str(w[0]), float(w[1]), float(w[2])))
    return words, meta


def norm(token: str) -> str:
    return re.sub(r"[^\w]", "", token.lower())


def tighten_pauses(x: np.ndarray, sr: int, max_pause: float, lo: float, hi: float) -> tuple[np.ndarray, list[tuple[float, float]]]:
    """Shorten silences longer than max_pause (between lo and hi seconds) to max_pause.

    Returns the new audio and the removed [start, end) intervals in original seconds.
    """
    hop = sr // 100
    n = len(x) // hop
    rms = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    lev = 20 * np.log10(rms + 1e-9)
    quiet = lev < max(-55.0, lev.max() - 45.0)
    cuts = []
    i = 0
    while i < n:
        if not quiet[i]:
            i += 1
            continue
        j = i
        while j < n and quiet[j]:
            j += 1
        s, e = i / 100, j / 100
        if s >= lo and e <= hi and e - s > max_pause:
            keep = max_pause / 2
            cuts.append((s + keep, e - keep))
        i = j
    if not cuts:
        return x, []
    xf = int(0.008 * sr)
    pieces, pos = [], 0
    for a, b in cuts:
        ia, ib = int(a * sr), int(b * sr)
        pieces.append(x[pos:ia])
        pos = ib
    pieces.append(x[pos:])
    out = pieces[0]
    ramp_out, ramp_in = np.linspace(1, 0, xf), np.linspace(0, 1, xf)
    for piece in pieces[1:]:
        joint = out[-xf:] * ramp_out + piece[:xf] * ramp_in
        out = np.concatenate([out[:-xf], joint, piece[xf:]])
    return out, cuts


def remap(t: float, cuts: list[tuple[float, float]]) -> float:
    shift = 0.0
    for a, b in cuts:
        if t >= b:
            shift += b - a
        elif t > a:
            shift += t - a
    return t - shift


def probe_duration(path: Path) -> float:
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        check=True, capture_output=True, text=True,
    )
    return float(out.stdout.strip())


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--audio", required=True, help="the downloaded MP3 (one take)")
    ap.add_argument("--words", required=True, help="word timestamps for that take")
    ap.add_argument("--storyboard", default=str(ROOT / "data" / "storyboard.json"))
    ap.add_argument("--out", default=str(ROOT / "audio" / "voiceover.mp3"))
    ap.add_argument("--max-sec", type=float, default=53.5,
                    help="longest read: the video adds ~1s, so 53.5 keeps it <= 54.5s (SOP: 45-55s)")
    ap.add_argument("--max-tempo", type=float, default=1.0,
                    help="time-stretch limit; 1.0 = never (stretching colours the voice)")
    ap.add_argument("--tempo", type=float, help="force a tempo instead of fitting to --max-sec (not recommended)")
    ap.add_argument("--max-pause", type=float, default=0.32, help="longest silence kept between words (0 = keep all)")
    ap.add_argument("--min-pause", type=float, default=0.22,
                    help="tightest pause limit tried when the read is longer than --max-sec")
    args = ap.parse_args()

    beats = json.loads(Path(args.storyboard).read_text())["beats"]
    words, meta = load_words(Path(args.words))
    lines = [b["voLine"].split() for b in beats]
    expected = sum(len(t) for t in lines)
    if len(words) != expected:
        print(f"[import] word count mismatch: timestamps have {len(words)}, voLines have {expected}")
        return 1
    if any(b[1] < a[1] for a, b in zip(words, words[1:])):
        print("[import] word timestamps are not in order")
        return 1

    segments_src = []
    i = 0
    mismatches = 0
    for beat, toks in zip(beats, lines):
        chunk = words[i : i + len(toks)]
        mismatches += sum(norm(a) != norm(w[0]) for a, w in zip(toks, chunk))
        segments_src.append((beat["id"], chunk[0][1], chunk[-1][2]))
        i += len(toks)
    if mismatches > max(3, expected // 20):
        print(f"[import] {mismatches} words differ from the storyboard text; is this the right take?")
        return 1

    import soundfile as sf

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    sr = 48000
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(args.audio), "-f", "f32le", "-ac", "1", "-ar", str(sr), "-"],
                         check=True, capture_output=True).stdout
    source = np.frombuffer(raw, np.float32).astype(np.float64)
    audio, cuts, pause = source, [], args.max_pause
    while pause > 0:
        audio, cuts = tighten_pauses(source, sr, pause, lo=words[0][2], hi=words[-1][1])
        if remap(words[-1][2], cuts) <= args.max_sec or pause <= args.min_pause + 1e-9:
            break
        pause = max(args.min_pause, round(pause - 0.02, 3))
    if pause != args.max_pause:
        print(f"[import] read was over {args.max_sec:.1f}s: pauses capped at {pause:.2f}s instead of {args.max_pause:.2f}s")
    removed = sum(b - a for a, b in cuts)
    segments_src = [(bid, remap(a, cuts), remap(z, cuts)) for bid, a, z in segments_src]
    speech_end = remap(words[-1][2], cuts)
    if speech_end > args.max_sec and args.max_tempo <= 1.0 and not args.tempo:
        print(f"[import] WARNING: read is {speech_end:.2f}s (> {args.max_sec:.1f}s) even with {pause:.2f}s pauses; "
              "kept at natural speed. Trim the script or pick the tighter take if the video runs over 55s.")
    tight = out.with_name("_voiceover_tight.wav")
    sf.write(tight, audio.astype(np.float32), sr, subtype="FLOAT")
    tempo = args.tempo or min(args.max_tempo, max(1.0, speech_end / args.max_sec))
    end_out = speech_end / tempo
    fade_st = max(0.0, end_out - 0.05)
    chain = []
    if abs(tempo - 1.0) > 1e-3:
        chain.append(f"rubberband=tempo={tempo:.4f}:pitch=1:transients=smooth")
    # cut at the last word, soften the edge, then leave a short tail of room tone
    chain += [f"atrim=end={end_out + 0.04:.3f}", f"afade=t=out:st={fade_st:.3f}:d=0.09", "apad=pad_dur=0.3"]
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(tight), "-af", ",".join(chain),
         "-ar", "48000", "-ac", "1", "-b:a", "192k", str(out)],
        check=True,
    )
    tight.unlink()
    engine = f"elevenlabs-mcp:{meta.get('voice_id', 'unknown')}"
    segments = [
        {"id": bid, "start": round(a / tempo, 4), "end": round(z / tempo, 4), "engine": engine}
        for bid, a, z in segments_src
    ]
    seg_path = out.with_name("voiceover_segments.json")
    seg_path.write_text(json.dumps({"sha1": sha1_file(out), "engine": engine, "tempo": round(tempo, 4),
                                    "pauses_removed_sec": round(removed, 3), "segments": segments}, indent=2) + "\n")
    dur = probe_duration(out)
    print(f"[import] {len(beats)} beats, {expected} words, {len(cuts)} long pauses tightened (-{removed:.2f}s), "
          f"tempo x{tempo:.3f}, speech {end_out:.2f}s, file {dur:.2f}s")
    for s in segments:
        print(f"  beat {s['id']:>2}: {s['start']:6.2f} -> {s['end']:6.2f}  ({s['end'] - s['start']:.2f}s)")
    if not 44.0 <= end_out <= args.max_sec + 0.05:
        print(f"[import] WARNING: read is {end_out:.2f}s, outside 44-{args.max_sec:.0f}s")
    print(f"[import] wrote {out.relative_to(ROOT) if out.is_relative_to(ROOT) else out} + {seg_path.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
