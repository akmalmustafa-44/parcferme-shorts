#!/usr/bin/env python3
"""Generate audio/voiceover.mp3 (+ audio/voiceover_segments.json) from data/storyboard.json.

Engines
  elevenlabs  ElevenLabs REST API "with-timestamps" (needs ELEVENLABS_API_KEY). Uses the
              house voice settings below and returns per-character timings, so every beat
              boundary is exact.
  kokoro      Local, offline neural TTS (Kokoro-82M ONNX, models/ folder). Each beat's line is
              synthesised separately and joined with natural pauses, so timings are exact too.

The preferred path in CLAUDE.md is the ElevenLabs *MCP* tool; this script is the scripted
equivalent and the offline fallback. If the MCP tool produced voiceover.mp3 instead, simply
skip this script: build_audio.py then derives beat timings from the audio itself.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pf_timeline import ROOT, sha1_file  # noqa: E402

ELEVEN = {
    "model_id": "eleven_turbo_v2_5",
    "voice_id": "jWKQ9ZMaw9ANaDZRrimc",  # Mike Mills - Commercial & Advertising
    "voice_settings": {"stability": 0.38, "similarity_boost": 0.82, "style": 0.55, "use_speaker_boost": True},
}

KOKORO_VOICE = "am_michael"
KOKORO_SPEED = 1.12

# Spoken forms for the local TTS (ElevenLabs handles these natively).
PRONUNCIATION = {
    r"\bParc Ferm[ée]\b": "Park Fair-may",
    r"\bF1\b": "F one",
    r"\bDRS\b": "D R S",
    r"\bVSC\b": "V S C",
    r"\bMGU-K\b": "M G U K",
    r"(\d+)\s?°C": r"\1 degrees",
}


def spoken(text: str) -> str:
    out = text
    for pat, rep in PRONUNCIATION.items():
        out = re.sub(pat, rep, out)
    return out


def write_outputs(audio: np.ndarray, sr: int, segments: list[dict], out_mp3: Path) -> None:
    wav = out_mp3.with_suffix(".wav")
    import soundfile as sf

    sf.write(wav, audio.astype(np.float32), sr)
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ar", "48000", "-ac", "1", "-b:a", "192k", str(out_mp3)],
        check=True,
    )
    wav.unlink()
    meta = {"sha1": sha1_file(out_mp3), "engine": segments and segments[0].get("engine"), "segments": segments}
    out_mp3.with_name("voiceover_segments.json").write_text(json.dumps(meta, indent=2) + "\n")


def trim_silence(x: np.ndarray, sr: int, thresh_db: float = -42.0) -> np.ndarray:
    hop = int(sr * 0.005)
    n = len(x) // hop
    if n == 0:
        return x
    rms = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    db = 20 * np.log10(rms + 1e-9)
    idx = np.flatnonzero(db > max(thresh_db, db.max() - 40))
    if len(idx) == 0:
        return x
    a = max(0, idx[0] * hop - int(0.015 * sr))
    b = min(len(x), (idx[-1] + 1) * hop + int(0.04 * sr))
    return x[a:b]


def gap_after(line: str) -> float:
    s = line.strip()
    if s.endswith("...") or s.endswith(","):
        return 0.12  # sentence continues into the next beat
    if s.endswith("?"):
        return 0.26
    return 0.2


def run_kokoro(beats: list[dict], out_mp3: Path, voice: str, speed: float) -> None:
    from kokoro_onnx import Kokoro

    model_dir = ROOT / "models"
    kok = Kokoro(str(model_dir / "kokoro-v1.0.onnx"), str(model_dir / "voices-v1.0.bin"))
    pieces: list[np.ndarray] = []
    segments: list[dict] = []
    sr = 24000
    t = 0.0
    for i, b in enumerate(beats):
        text = spoken(b["voLine"]).replace("...", ",").strip()
        samples, sr = kok.create(text, voice=voice, speed=speed, lang="en-us")
        samples = trim_silence(np.asarray(samples, dtype=np.float32), sr)
        dur = len(samples) / sr
        segments.append({"id": b["id"], "start": round(t, 4), "end": round(t + dur, 4), "engine": f"kokoro:{voice}"})
        pieces.append(samples)
        t += dur
        if i < len(beats) - 1:
            g = gap_after(b["voLine"])
            pieces.append(np.zeros(int(g * sr), dtype=np.float32))
            t += g
        print(f"  beat {b['id']:>2}: {dur:4.2f}s  {b['voLine']}")
    audio = np.concatenate(pieces)
    peak = float(np.max(np.abs(audio))) or 1.0
    audio = audio / peak * 0.89
    write_outputs(audio, sr, segments, out_mp3)


def run_elevenlabs(beats: list[dict], out_mp3: Path) -> None:
    # On Claude Code cloud environments the key is a network secret injected by the proxy, so
    # a placeholder is enough; locally, export ELEVENLABS_API_KEY=sk_...
    key = os.environ.get("ELEVENLABS_API_KEY") or "proxy-injected"
    lines = [b["voLine"].strip() for b in beats]
    text = " ".join(lines)
    body = json.dumps({"text": text, "model_id": ELEVEN["model_id"], "voice_settings": ELEVEN["voice_settings"]}).encode()
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVEN['voice_id']}/with-timestamps?output_format=mp3_44100_192"
    req = urllib.request.Request(url, data=body, method="POST", headers={"Content-Type": "application/json", "xi-api-key": key})
    try:
        with urllib.request.urlopen(req, timeout=120) as resp:
            data = json.loads(resp.read())
    except urllib.error.HTTPError as err:  # surface ElevenLabs' explanation (bad key, quota...)
        raise SystemExit(f"[vo] ElevenLabs HTTP {err.code}: {err.read().decode(errors='replace')[:400]}")
    raw = out_mp3.with_name("voiceover_raw.mp3")
    raw.write_bytes(base64.b64decode(data["audio_base64"]))
    align = data.get("alignment") or data["normalized_alignment"]  # alignment indexes the input text
    starts = align["character_start_times_seconds"]
    ends = align["character_end_times_seconds"]
    segments = []
    pos = 0
    for b, line in zip(beats, lines):
        a, z = pos, pos + len(line) - 1
        segments.append(
            {"id": b["id"], "start": round(starts[min(a, len(starts) - 1)], 4), "end": round(ends[min(z, len(ends) - 1)], 4), "engine": "elevenlabs"}
        )
        pos += len(line) + 1
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-ar", "48000", "-ac", "1", "-b:a", "192k", str(out_mp3)], check=True)
    raw.unlink()
    meta = {"sha1": sha1_file(out_mp3), "engine": "elevenlabs", "segments": segments}
    out_mp3.with_name("voiceover_segments.json").write_text(json.dumps(meta, indent=2) + "\n")


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--storyboard", default=str(ROOT / "data" / "storyboard.json"))
    ap.add_argument("--out", default=str(ROOT / "audio" / "voiceover.mp3"))
    ap.add_argument("--engine", choices=["auto", "elevenlabs", "kokoro"], default="auto")
    ap.add_argument("--voice", default=KOKORO_VOICE, help="Kokoro voice id (kokoro engine)")
    ap.add_argument("--speed", type=float, default=KOKORO_SPEED, help="Kokoro speaking rate (kokoro engine)")
    args = ap.parse_args()

    sb = json.loads(Path(args.storyboard).read_text())
    beats = sb["beats"]
    missing = [b["id"] for b in beats if not b.get("voLine")]
    if missing:
        print(f"every beat needs a voLine; missing on beats {missing}")
        return 1
    words = sum(len(b["voLine"].split()) for b in beats)
    print(f"[vo] {len(beats)} beats, {words} words")
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)

    engine = args.engine
    if engine == "auto":
        engine = "elevenlabs" if os.environ.get("ELEVENLABS_API_KEY") else "kokoro"
    if engine == "elevenlabs":
        run_elevenlabs(beats, out)
    else:
        run_kokoro(beats, out, args.voice, args.speed)
    dur = float(
        subprocess.run(
            ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(out)],
            capture_output=True, text=True, check=True,
        ).stdout
    )
    print(f"[vo] engine={engine} -> {out.relative_to(ROOT)} ({dur:.2f}s)")
    if not 44 <= dur <= 52:
        print("[vo] WARNING: voiceover outside the 45-52s target; tighten the script or adjust --speed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
