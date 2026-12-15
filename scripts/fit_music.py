#!/usr/bin/env python3
"""Fit a generated music track to the episode length so its ending lands on the last frame.

AI music models tend to wrap up a few seconds early (a 54 s request often fades out by ~47 s).
Rather than time-stretching the whole track, this repeats whole bars of the groove just before
the ending: it estimates the tempo, picks a run of bars, refines the loop length by waveform
correlation so the joint is seamless, and crossfades it. The ending (final hit + tail) is kept
intact and moved to the end of the video.

    .venv/bin/python scripts/fit_music.py --in take.mp3            # length from storyboard + voiceover
    .venv/bin/python scripts/fit_music.py --in take.mp3 --target 53.0

Writes audio/music_bed.mp3 (48 kHz stereo), which build_audio.py picks up automatically.
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pf_timeline import ROOT, SR, load_audio, resolve_timeline  # noqa: E402


def frame_db(mono: np.ndarray, hop: int) -> np.ndarray:
    n = len(mono) // hop
    rms = np.sqrt(np.mean(mono[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    return 20 * np.log10(rms + 1e-9)


def onset_envelope(mono: np.ndarray, hop: int) -> np.ndarray:
    win = 2048
    n = (len(mono) - win) // hop
    frames = np.lib.stride_tricks.as_strided(mono, (n, win), (mono.strides[0] * hop, mono.strides[0]))
    spec = np.abs(np.fft.rfft(frames * np.hanning(win), axis=1))
    flux = np.maximum(0, np.diff(np.log1p(spec * 10), axis=0)).sum(axis=1)
    return flux - np.convolve(flux, np.ones(16) / 16, mode="same")


def estimate_beat(mono: np.ndarray) -> float:
    """Beat length in seconds (tempo searched between 80 and 170 BPM)."""
    hop = 256
    env = onset_envelope(mono, hop)
    env = env - env.mean()
    ac = np.correlate(env, env, mode="full")[len(env) - 1 :]
    fps = SR / hop
    lags = np.arange(len(ac)) / fps
    ok = (lags >= 60 / 170) & (lags <= 60 / 80)
    lag = np.argmax(np.where(ok, ac, -np.inf))
    # parabolic refinement of the peak
    if 0 < lag < len(ac) - 1:
        a, b, c = ac[lag - 1], ac[lag], ac[lag + 1]
        lag = lag + 0.5 * (a - c) / (a - 2 * b + c + 1e-12)
    return lag / fps


def best_loop(mono: np.ndarray, t0: int, length: int, search: int, bar: float) -> tuple[int, float]:
    """Loop length near `length` that keeps the drum hits on the grid across the joint.

    Compares the onset envelope of the two bars after t0 with the two bars after t0 + loop, so
    the repeat lines up rhythmically (raw waveform correlation would chase chord changes). The
    exact bar multiple wins unless another length is clearly better.
    """
    hop = 64
    env = onset_envelope(mono, hop)
    w = int(2 * bar * SR / hop)
    a = t0 // hop
    ref = env[a : a + w] - env[a : a + w].mean()

    def score(cand: int) -> float:
        b = (t0 + cand) // hop
        seg = env[b : b + w] - env[b : b + w].mean()
        if len(seg) < w:
            return -2.0
        return float(np.dot(ref, seg) / (np.linalg.norm(ref) * np.linalg.norm(seg) + 1e-12))

    exact = score(length)
    cands = [(score(c), c) for c in range(length - search, length + search + 1, hop // 2)]
    best, best_len = max(cands)
    if exact >= best - 0.03:
        return length, exact
    return best_len, best


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--in", dest="src", required=True, help="generated music (mp3/wav)")
    ap.add_argument("--target", type=float, help="video length in seconds (default: resolved from the current voiceover)")
    ap.add_argument("--out", default=str(ROOT / "audio" / "music_bed.mp3"))
    args = ap.parse_args()

    if args.target:
        target = args.target
    else:
        storyboard = json.loads((ROOT / "data" / "storyboard.json").read_text())
        target = resolve_timeline(storyboard, ROOT / "audio" / "voiceover.mp3")["totalSec"]
    x = load_audio(Path(args.src), SR, 2)
    mono = x.mean(axis=1)
    hop = SR // 10
    db = frame_db(mono, hop)
    loud = db.max()
    # where the music has really ended (last frame within 30 dB of the loudest)
    sound_end = (len(db) - np.argmax(db[::-1] > loud - 30)) / 10
    # where the outro starts: last time the 2 s average is still within 4 dB of the groove level
    smooth = np.convolve(db, np.ones(20) / 20, mode="same")
    groove = np.median(smooth[50 : int(sound_end * 10) - 80])
    outro = (np.flatnonzero(smooth[: int(sound_end * 10)] > groove - 4)[-1] - 10) / 10
    need = target - 0.15 - sound_end
    beat = estimate_beat(mono)
    bar = 4 * beat
    print(f"[music] {len(x) / SR:.1f}s file, tempo {60 / beat:.1f} BPM (bar {bar:.3f}s), "
          f"groove until {outro:.1f}s, sound until {sound_end:.1f}s, video {target:.2f}s")

    out = x
    if need > 0.4:
        bars = max(1, int(round(need / bar)))
        t0 = int((outro - bars * bar - 2 * bar) * SR)
        if t0 < 4 * SR:
            print("[music] track too short to extend cleanly")
            return 1
        loop, score = best_loop(mono, t0, int(round(bars * bar * SR)), search=int(0.03 * SR), bar=bar)
        xf = int(0.03 * SR)
        fade_out = np.cos(np.linspace(0, np.pi / 2, xf))[:, None]
        fade_in = np.sin(np.linspace(0, np.pi / 2, xf))[:, None]
        head = x[: t0 + loop].copy()
        tail = x[t0:].copy()
        joint = head[-xf:] * fade_out + tail[:xf] * fade_in
        out = np.concatenate([head[:-xf], joint, tail[xf:]])
        print(f"[music] repeated {bars} bar(s) from {t0 / SR:.2f}s (+{loop / SR:.2f}s, joint match {score:.2f})")
    end = int(target * SR)
    if len(out) < end:
        out = np.pad(out, ((0, end - len(out)), (0, 0)))
    out = out[:end]
    ramp = int(0.6 * SR)
    out[-ramp:] *= np.linspace(1, 0, ramp)[:, None] ** 2

    import soundfile as sf

    dst = Path(args.out)
    wav = dst.with_suffix(".tmp.wav")
    sf.write(wav, out.astype(np.float32), SR, subtype="FLOAT")
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(wav), "-ar", str(SR), "-ac", "2", "-b:a", "256k", str(dst)], check=True)
    wav.unlink()
    new_end = (len(frame_db(out.mean(axis=1), hop)) - np.argmax(frame_db(out.mean(axis=1), hop)[::-1] > loud - 30)) / 10
    print(f"[music] wrote {dst.relative_to(ROOT) if dst.is_relative_to(ROOT) else dst} ({target:.2f}s, music now sounds until {new_end:.1f}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
