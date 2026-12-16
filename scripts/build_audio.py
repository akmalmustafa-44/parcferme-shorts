#!/usr/bin/env python3
"""Parc Fermé micro-SFX generator + auto-ducking mixer.

Reads data/storyboard.json, resolves the beat timeline against audio/voiceover.mp3 (see
pf_timeline.py), synthesises crisp, subtle UI sound design with numpy/scipy and mixes it
under the voiceover:

  * whoosh  on every scene transition (peaks on the cut, pans with the camera move)
  * pop     on every callout appearance (same frame the TechCallout dot lands)
  * impact  on frame 0 (hook)
  * clack   when the DRS / active-aero flap changes state
  * blip    when the tyre compound swaps (stripe colour change)
  * sizzle  when the brakes start glowing
  * card    soft rise when an info card slides in
  * click   steering-wheel presses (wheelPress / wheelPressSec): button tick, rotary detents,
            paddle snap, shift-light beeps, quick-release clack
  * chime   LED light panel switching (lightPanel): two-tone alert for VSC/SC, rising for green
  * holo    hologram ghost car materialising / dissolving (ghostCar, ghostOutSec)
  * spool   speed changes on screen (speedFrom -> speed): engine winding down or launching
  * warn    VSC delta going negative (ghostX crossing behind, or vscDelta crossing zero), the
            underfloor flow stalling (stall) and the plank warning (plankWarn)
  * suck    ground-effect suction: low-pressure field / downforce arrows switching on, or the
            car dropping >= 15 mm (rideHeight)
  * xray    bodywork turning into a hologram and back (xray)
  * thump   porpoising: the plank slamming into the track (porpoiseSec / porpoise)
  * sparks  titanium-skid crackle on every porpoise contact and through `sparks` showers
  * sputter stalled underfloor flow choking (stall)
  * servo   the floor flattening to the 2026 shape (floorFlat)
  * music   optional bed (audio/music_bed.mp3 or --music), levelled against the voice
            (--music-db, default -9 dB) and ducked a further --music-duck-db under speech

The SFX bus is side-chain ducked under the voice (fast attack, smooth release), the mix is
loudness-normalised to -14 LUFS / -1.5 dBTP (two-pass ffmpeg loudnorm) and written to
audio/final_mix.mp3. The resolved timeline is saved to data/timeline.json for the video.

Usage:  .venv/bin/python scripts/build_audio.py [--sfx-gain-db 0] [--duck-db -7] [--music path]
                                                [--music-db -9] [--music-duck-db -5] [--no-music]
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

import numpy as np
from scipy import signal

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pf_timeline import ROOT, SR, describe, load_audio, resolve_timeline, write_timeline  # noqa: E402

RNG = np.random.default_rng(20261214)
FPS_DEFAULT = 60
FLAP_DELAY_FRAMES = 7  # must match the DRS spring delay in studio/src/lib/timeline.ts
SWAP_DELAY_FRAMES = 6  # compound colour swap delay
GLOW_DELAY_FRAMES = 4
CARD_DELAY_FRAMES = 4


def flaps_move(b: dict, prev: dict | None) -> bool:
    """True when the DRS or front flap changes state during beat b (mirrors timeline.ts)."""
    for key in ("drsOpen", "frontFlapOpen"):
        start = b.get(key + "From")
        if start is None:
            start = (prev or b).get(key)
        if bool(start) != bool(b.get(key)):
            return True
    return False


def db(x: float) -> float:
    return 10 ** (x / 20)


def env_adsr(n: int, attack: float, decay_tau: float, sr: int = SR) -> np.ndarray:
    t = np.arange(n) / sr
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    d = np.exp(-np.maximum(t - attack, 0) / decay_tau)
    return a * d


def pan_stereo(mono: np.ndarray, pan: np.ndarray | float) -> np.ndarray:
    p = np.clip(np.asarray(pan, dtype=float), -1, 1)
    ang = (p + 1) * np.pi / 4
    return np.stack([mono * np.cos(ang), mono * np.sin(ang)], axis=-1)


def svf_bandpass(x: np.ndarray, fc: np.ndarray, q: float) -> np.ndarray:
    """Chamberlin state-variable band-pass with a per-sample cutoff (smooth sweeps)."""
    out = np.zeros_like(x)
    low = band = 0.0
    damp = 1.0 / q
    f = 2 * np.sin(np.pi * np.clip(fc, 20, SR / 6) / SR)
    for i in range(len(x)):
        high = x[i] - low - damp * band
        band += f[i] * high
        low += f[i] * band
        out[i] = band
    return out


# --- sound design -------------------------------------------------------------------

def whoosh(dur: float = 0.52, peak: float = 0.34, f_lo: float = 380, f_hi: float = 3600, pan_dir: float = 1.0) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = RNG.standard_normal(n)
    # cutoff sweeps up to the peak then falls (doppler-ish)
    rise = np.clip(t / peak, 0, 1)
    fall = np.clip((t - peak) / (dur - peak), 0, 1)
    fc = np.where(t < peak, f_lo * (f_hi / f_lo) ** (rise ** 1.6), f_hi * (f_lo * 1.6 / f_hi) ** (fall ** 0.8))
    body = svf_bandpass(noise, fc, q=1.1)
    air = signal.sosfilt(signal.butter(2, 5500, "highpass", fs=SR, output="sos"), noise) * 0.25
    env = np.where(t < peak, rise ** 2.4, np.exp(-(t - peak) / 0.085))
    mono = (body + air * (rise ** 3)) * env
    mono /= np.max(np.abs(mono)) + 1e-9
    pan = pan_dir * (-0.55 + 1.1 * np.clip(t / dur, 0, 1))
    return pan_stereo(mono, pan)


def pop(freq: float = 1250.0, dur: float = 0.16) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = freq * (1 + 0.55 * np.exp(-t / 0.012))
    phase = 2 * np.pi * np.cumsum(f) / SR
    tone = np.sin(phase) * env_adsr(n, 0.0015, 0.045)
    click = RNG.standard_normal(n) * env_adsr(n, 0.0003, 0.0018)
    click = signal.sosfilt(signal.butter(2, 3000, "highpass", fs=SR, output="sos"), click)
    thump = np.sin(2 * np.pi * 170 * t) * env_adsr(n, 0.001, 0.03) * 0.45
    mono = tone + 0.5 * click + thump
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def impact(dur: float = 0.9) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 42 + 95 * np.exp(-t / 0.09)
    sub = np.sin(2 * np.pi * np.cumsum(f) / SR) * env_adsr(n, 0.003, 0.28)
    noise = signal.sosfilt(signal.butter(2, [300, 4000], "bandpass", fs=SR, output="sos"), RNG.standard_normal(n))
    crack = noise * env_adsr(n, 0.001, 0.06)
    mono = sub + 0.35 * crack
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def clack(dur: float = 0.22) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR

    def hit(t0: float, amp: float) -> np.ndarray:
        tt = np.maximum(t - t0, 0)
        on = (t >= t0).astype(float)
        partials = sum(np.sin(2 * np.pi * fr * tt) * np.exp(-tt / dc) for fr, dc in [(1180, 0.02), (2650, 0.012), (4100, 0.008)])
        return amp * on * partials

    thunk = np.sin(2 * np.pi * 95 * t) * env_adsr(n, 0.001, 0.035)
    mono = hit(0.0, 1.0) + hit(0.048, 0.55) + 0.6 * thunk
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.15)


def blip(dur: float = 0.2) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for t0, fr in [(0.0, 880.0), (0.06, 1320.0)]:
        tt = np.maximum(t - t0, 0)
        out += (t >= t0) * np.sin(2 * np.pi * fr * tt) * np.exp(-tt / 0.035) * np.clip(tt / 0.002, 0, 1)
    out /= np.max(np.abs(out)) + 1e-9
    return pan_stereo(out, -0.1)


def sizzle(dur: float = 0.9) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = RNG.standard_normal(n)
    fc = 500 + 2200 * np.clip(t / dur, 0, 1)
    body = svf_bandpass(noise, fc, q=0.8)
    crackle = (RNG.random(n) > 0.9985) * RNG.standard_normal(n) * 3.0
    crackle = signal.sosfilt(signal.butter(2, 2500, "highpass", fs=SR, output="sos"), crackle)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5
    mono = (body + 0.5 * crackle) * env
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.2)


def tick(freq: float = 3400.0, body_hz: float = 240.0, dur: float = 0.07) -> np.ndarray:
    """Crisp switch click: filtered noise transient + short metallic ring + tiny body thump."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = signal.sosfilt(signal.butter(2, 2500, "highpass", fs=SR, output="sos"), RNG.standard_normal(n))
    transient = noise * env_adsr(n, 0.0002, 0.0016)
    ring = np.sin(2 * np.pi * freq * t) * env_adsr(n, 0.0004, 0.006)
    body = np.sin(2 * np.pi * body_hz * t) * env_adsr(n, 0.0008, 0.012)
    mono = transient + 0.6 * ring + 0.5 * body
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def wheel_sfx(control: str) -> tuple[np.ndarray | None, float]:
    """(clip, gain dB) for a steering-wheel press (None for silent cue_* marks)."""
    if control.startswith("cue_"):
        return None, 0.0
    if control.startswith("btn_"):
        return tick(3600.0, 260.0), -15.0
    if control.startswith("rotary_"):
        a, b = tick(4300.0, 320.0, 0.05), tick(3900.0, 300.0, 0.05)
        clip = np.zeros((int(0.12 * SR), 2))
        clip[: len(a)] += a
        k = int(0.045 * SR)
        clip[k : k + len(b)] += 0.8 * b
        return clip, -16.0
    if control == "paddle_shift":
        return clack(0.16), -17.0
    if control == "paddle_clutch":
        return clack(0.2), -18.0
    if control == "quick_release":
        return clack(0.24), -14.0
    if control == "shift_lights":
        n = int(0.26 * SR)
        t = np.arange(n) / SR
        out = np.zeros(n)
        for t0 in (0.0, 0.085, 0.17):
            tt = np.maximum(t - t0, 0)
            out += (t >= t0) * np.sin(2 * np.pi * 2093.0 * tt) * np.exp(-tt / 0.03) * np.clip(tt / 0.002, 0, 1)
        out /= np.max(np.abs(out)) + 1e-9
        return pan_stereo(out, 0.0), -22.0
    return tick(), -16.0


def wheel_press_times(b: dict) -> list[tuple[str, float]]:
    """Mirror of wheelPressTimes() in studio/src/lib/timeline.ts."""
    secs = b.get("wheelPressSec") or []
    return [(c, secs[i] if i < len(secs) else 0.45 + 0.5 * i) for i, c in enumerate(b.get("wheelPress") or [])]


def beeps(freqs: list[float], step: float = 0.13, tone: float = 0.1, harm: float = 0.25) -> np.ndarray:
    """Short clean sine beeps in sequence (panel chime, delta warning)."""
    n = int((step * (len(freqs) - 1) + tone + 0.12) * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    for i, f in enumerate(freqs):
        tt = t - i * step
        on = (tt >= 0) & (tt < tone + 0.12)
        env = np.clip(tt / 0.004, 0, 1) * np.where(tt < tone, 1.0, np.exp(-(tt - tone) / 0.03))
        out += on * env * (np.sin(2 * np.pi * f * tt) + harm * np.sin(2 * np.pi * 2 * f * tt))
    out /= np.max(np.abs(out)) + 1e-9
    return pan_stereo(out, 0.0)


def holo_sweep(dur: float = 0.75, rising: bool = True) -> np.ndarray:
    """Hologram build / dissolve: glittery band-passed noise sweeping up (or down) plus a soft tone."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    k = u if rising else 1 - u
    fc = 900 * (9 ** k)
    noise = svf_bandpass(RNG.standard_normal(n), fc, q=6.0)
    glitter = np.sin(2 * np.pi * (1800 + 2600 * k) * t) * (0.5 + 0.5 * np.sign(np.sin(2 * np.pi * 38 * t)))
    env = np.sin(np.pi * u) ** 1.5
    mono = (noise / (np.max(np.abs(noise)) + 1e-9) + 0.25 * glitter) * env
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, np.linspace(-0.4, 0.4, n) if rising else np.linspace(0.4, -0.4, n))


def spool(f0: float, f1: float, dur: float = 1.1) -> np.ndarray:
    """Engine note gliding from f0 to f1 Hz (slow-down or launch): buzzy harmonics, low-passed."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    f = f0 * (f1 / f0) ** (u ** 0.7)
    ph = 2 * np.pi * np.cumsum(f) / SR
    mono = sum((0.8 ** h) * np.sin(h * ph) for h in range(1, 9))
    b, a = signal.butter(2, 1800 / (SR / 2), "low")
    mono = signal.lfilter(b, a, mono)
    env = np.clip(t / 0.04, 0, 1) * np.clip((dur - t) / 0.35, 0, 1)
    mono = mono * env
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def thump(dur: float = 0.34) -> np.ndarray:
    """Plank slamming into the track: a deep body thud with a hard scrape transient."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    f = 62 * (0.62 ** np.clip(t / dur, 0, 1))
    body = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t / 0.09)
    click = svf_bandpass(RNG.standard_normal(n), np.full(n, 2600.0), q=0.9) * np.exp(-t / 0.012)
    scrape = svf_bandpass(RNG.standard_normal(n), np.full(n, 5200.0), q=1.2) * np.exp(-t / 0.07) * 0.35
    mono = body + 0.45 * click + scrape
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def crackle(dur: float, density: float = 260.0, bursty: bool = False, seed: int = 0) -> np.ndarray:
    """Spark crackle: a shower of tiny bright clicks over a metallic hiss (titanium on asphalt)."""
    rng = np.random.default_rng(1234 + seed)
    n = int(dur * SR)
    t = np.arange(n) / SR
    out = np.zeros(n)
    k = int(density * dur)
    for at in rng.uniform(0, dur, k):
        if bursty and rng.uniform() > 0.25 + 0.75 * max(0.0, np.sin(at * 9.1) * np.sin(at * 3.7 + 1.3)):
            continue
        i = int(at * SR)
        m = min(n - i, int(0.006 * SR))
        out[i : i + m] += rng.uniform(0.3, 1.0) * rng.standard_normal(m) * np.exp(-np.arange(m) / (0.0012 * SR))
    hiss = svf_bandpass(rng.standard_normal(n), np.full(n, 6500.0), q=0.7) * 0.18
    b, a = signal.butter(2, 1800 / (SR / 2), "high")
    mono = signal.lfilter(b, a, out) + hiss
    env = np.clip(t / 0.01, 0, 1) * np.clip((dur - t) / min(0.25, dur / 2), 0, 1)
    mono *= env
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def suck(dur: float = 0.6) -> np.ndarray:
    """Suction: an inhaling noise rise that lands on a soft low 'whump' (car pulled down)."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    u = np.clip(t / dur, 0, 1)
    rise = svf_bandpass(RNG.standard_normal(n), 2400 * (0.25 ** u), q=1.6) * u ** 2.2
    hit_t = np.clip(t - dur * 0.82, 0, None)
    whump = np.sin(2 * np.pi * 48 * hit_t) * np.exp(-hit_t / 0.08) * (t >= dur * 0.82)
    mono = rise / (np.max(np.abs(rise)) + 1e-9) * 0.7 + whump
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def sputter(dur: float = 0.7) -> np.ndarray:
    """Choking airflow: low turbulent noise chopped into irregular gusts."""
    n = int(dur * SR)
    t = np.arange(n) / SR
    noise = svf_bandpass(RNG.standard_normal(n), np.full(n, 260.0), q=0.8)
    chop = (np.sin(2 * np.pi * 13 * t) + 0.6 * np.sin(2 * np.pi * 21 * t + 1.0)) > 0.2
    env = np.clip(t / 0.03, 0, 1) * np.exp(-t / (dur * 0.6))
    mono = noise * chop * env
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


def porpoise_contacts(b: dict, length_sec: float) -> list[float]:
    """Beat-local seconds the plank hits the track (mirrors porpoiseContacts in lib/timeline.ts)."""
    if b.get("porpoiseSec"):
        return list(b["porpoiseSec"])
    if not b.get("porpoise"):
        return []
    start = b.get("porpoiseDelaySec", 0.12)
    period = b.get("porpoisePeriodSec", 0.42)
    out = []
    k = 0
    while start + k * period <= length_sec - 0.12:
        out.append(start + k * period)
        k += 1
    return out


def card_rise(dur: float = 0.42) -> np.ndarray:
    n = int(dur * SR)
    t = np.arange(n) / SR
    fc = 300 * (8 ** np.clip(t / dur, 0, 1))
    mono = svf_bandpass(RNG.standard_normal(n), fc, q=1.4) * np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 2
    mono /= np.max(np.abs(mono)) + 1e-9
    return pan_stereo(mono, 0.0)


# --- mixing -------------------------------------------------------------------------

def place(bus: np.ndarray, clip: np.ndarray, at_sec: float, gain_db: float) -> None:
    start = int(round(at_sec * SR))
    if start >= len(bus):
        return
    if start < 0:
        clip = clip[-start:]
        start = 0
    end = min(len(bus), start + len(clip))
    bus[start:end] += clip[: end - start] * db(gain_db)


def duck_curve(vo_mono: np.ndarray, depth_db: float, thresh_db: float = -36.0, attack: float = 0.012, release: float = 0.24) -> np.ndarray:
    """Side-chain gain (linear, per sample) that dips the SFX bus while the voice speaks."""
    hop = 48  # 1 kHz control rate
    n = len(vo_mono) // hop + 1
    padded = np.pad(vo_mono, (0, n * hop - len(vo_mono)))
    rms = np.sqrt(np.mean(padded.reshape(n, hop) ** 2, axis=1) + 1e-12)
    level = 20 * np.log10(rms + 1e-9)
    amount = np.clip((level - thresh_db) / 8.0, 0, 1)  # soft knee over 8 dB
    target = depth_db * amount
    g = np.zeros(n)
    a_coef = np.exp(-1 / (attack * 1000))
    r_coef = np.exp(-1 / (release * 1000))
    cur = 0.0
    for i in range(n):
        coef = a_coef if target[i] < cur else r_coef
        cur = coef * cur + (1 - coef) * target[i]
        g[i] = cur
    gains = np.interp(np.arange(len(vo_mono)) / hop, np.arange(n), g)
    return 10 ** (gains / 20)


def active_rms_db(x: np.ndarray, floor_db: float = 30.0) -> float:
    """RMS level (dBFS) over the 10 ms frames within floor_db of the loudest one (skips silence)."""
    hop = SR // 100
    n = len(x) // hop
    rms = np.sqrt(np.mean(x[: n * hop].reshape(n, hop) ** 2, axis=1) + 1e-12)
    lev = 20 * np.log10(rms + 1e-9)
    active = rms[lev > lev.max() - floor_db]
    return float(20 * np.log10(np.sqrt(np.mean(active**2)) + 1e-9))


def loudnorm_encode(wav_in: Path, mp3_out: Path, target_i: float = -14.0, tp: float = -1.5) -> dict:
    first = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", str(wav_in), "-af", f"loudnorm=I={target_i}:TP={tp}:LRA=11:print_format=json", "-f", "null", "-"],
        capture_output=True, text=True, check=True,
    ).stderr
    m = json.loads(re.findall(r"\{[^{}]*\}", first, re.S)[-1])
    af = (
        f"loudnorm=I={target_i}:TP={tp}:LRA=11:measured_I={m['input_i']}:measured_TP={m['input_tp']}:"
        f"measured_LRA={m['input_lra']}:measured_thresh={m['input_thresh']}:offset={m['target_offset']}:linear=true"
    )
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", "-i", str(wav_in), "-af", af, "-ar", "48000", "-c:a", "libmp3lame", "-b:a", "320k", str(mp3_out)],
        check=True,
    )
    return m


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--storyboard", default=str(ROOT / "data" / "storyboard.json"))
    ap.add_argument("--vo", default=str(ROOT / "audio" / "voiceover.mp3"))
    ap.add_argument("--out", default=str(ROOT / "audio" / "final_mix.mp3"))
    ap.add_argument("--music", default=str(ROOT / "audio" / "music_bed.mp3"), help="optional music bed (ignored if missing)")
    ap.add_argument("--no-music", action="store_true", help="leave the music bed out")
    ap.add_argument("--music-db", type=float, default=-9.0, help="bed level vs the voice (RMS) between lines")
    ap.add_argument("--music-duck-db", type=float, default=-5.0, help="extra bed attenuation while the voice speaks")
    ap.add_argument("--sfx-gain-db", type=float, default=0.0, help="overall SFX trim")
    ap.add_argument("--duck-db", type=float, default=-7.0, help="SFX attenuation while the voice is active")
    ap.add_argument("--keep-stems", action="store_true", help="also write audio/stems/*.wav")
    args = ap.parse_args()

    sb = json.loads(Path(args.storyboard).read_text())
    vo_path = Path(args.vo)
    if not vo_path.exists():
        print(f"missing voiceover: {vo_path}")
        return 1

    timeline = resolve_timeline(sb, vo_path)
    write_timeline(timeline)
    print(describe(timeline, sb))
    fps = timeline.get("fps", FPS_DEFAULT)

    total = timeline["totalSec"]
    n = int(np.ceil(total * SR))
    vo = load_audio(vo_path, SR, 2)
    vo_bus = np.zeros((n, 2), dtype=np.float64)
    off = int(round(timeline["voOffsetSec"] * SR))
    vo_bus[off : off + len(vo)] = vo[: max(0, n - off)]

    sfx = np.zeros((n, 2), dtype=np.float64)
    g = args.sfx_gain_db
    beats = sb["beats"]
    tl = timeline["beats"]
    events = []

    place(sfx, impact(), 0.0, -11 + g)
    events.append((0.0, "impact"))
    for i, (b, t) in enumerate(zip(beats, tl)):
        if i > 0:
            w = whoosh(pan_dir=1.0 if i % 2 else -1.0, f_hi=3200 + 300 * (i % 3))
            place(sfx, w, t["start"] - 0.34, -16 + g)
            events.append((t["start"], "whoosh"))
            prev = beats[i - 1]
            if prev.get("tireCompound") != b.get("tireCompound"):
                at = t["start"] + SWAP_DELAY_FRAMES / fps
                place(sfx, blip(), at, -19 + g)
                events.append((at, "blip"))
            if b.get("glowBrakes") and not prev.get("glowBrakes"):
                at = t["start"] + GLOW_DELAY_FRAMES / fps
                place(sfx, sizzle(), at, -20 + g)
                events.append((at, "sizzle"))
        if flaps_move(b, beats[i - 1] if i > 0 else None):
            delay = b.get("flapDelaySec")
            delay = FLAP_DELAY_FRAMES / fps if delay is None else round(delay * fps) / fps
            at = t["start"] + delay + 0.04
            place(sfx, clack(), at, -16 + g)
            events.append((at, "clack"))
        for control, at_local in wheel_press_times(b):
            at = t["startFrame"] / fps + at_local
            clip, gain = wheel_sfx(control)
            if clip is None:
                continue
            place(sfx, clip, at, gain + g)
            events.append((at, "click"))
        if b.get("calloutLabel") and b.get("calloutTarget"):
            place(sfx, pop(freq=1150 + 90 * (i % 4)), t["calloutSec"], -14 + g)
            events.append((t["calloutSec"], "pop"))
        if b.get("infoCard"):
            at = t["start"] + CARD_DELAY_FRAMES / fps
            place(sfx, card_rise(), at, -20 + g)
            events.append((at, "card"))
        beat_t0 = t["startFrame"] / fps
        prev = beats[i - 1] if i > 0 else None
        # LED light panel: chime when it switches mode or pops in showing a mode (mirrors timeline.ts).
        cur_panel = b.get("lightPanel")
        from_panel = b["lightPanelFrom"] if "lightPanelFrom" in b else (prev.get("lightPanel") if prev else cur_panel)
        panel_at = None
        if cur_panel and from_panel and from_panel != cur_panel:
            panel_at = beat_t0 + b.get("panelDelaySec", 0.12)
        elif cur_panel and (not from_panel or i == 0) and cur_panel != "off":
            panel_at = beat_t0 + 0.1
        if panel_at is not None:
            freqs = [988.0, 1319.0, 1760.0] if cur_panel == "green" else [1175.0, 880.0, 1175.0, 880.0]
            place(sfx, beeps(freqs, step=0.11, tone=0.08), panel_at, -21 + g)
            events.append((panel_at, "chime"))
        # Hologram ghost car: build / dissolve sweeps.
        prev_ghost = None
        if prev is not None:
            prev_ghost = False if prev.get("ghostOutSec") is not None else bool(prev.get("ghostCar"))
        g_from = b.get("ghostCarFrom", prev_ghost if prev_ghost is not None else b.get("ghostCar"))
        if bool(g_from) != bool(b.get("ghostCar")):
            at = beat_t0 + b.get("ghostDelaySec", 0.12)
            place(sfx, holo_sweep(rising=bool(b.get("ghostCar"))), at, -19 + g)
            events.append((at, "holo"))
        if b.get("ghostCar") and b.get("ghostOutSec") is not None:
            at = beat_t0 + b["ghostOutSec"]
            place(sfx, holo_sweep(rising=False), at, -19 + g)
            events.append((at, "holo"))
        # Speed changes you can see: engine winds down or launches.
        s_from = b.get("speedFrom", prev.get("speed", 1) if prev else b.get("speed", 1))
        s_to = b.get("speed", 1)
        if abs(s_to - s_from) >= 0.5 and (b.get("speedFrom") is not None or b.get("speedDelaySec")):
            at = beat_t0 + b.get("speedDelaySec", 0.0)
            clip = spool(150.0, 62.0, 1.3) if s_to < s_from else spool(70.0, 210.0, 1.2)
            place(sfx, clip, at, -21 + g)
            events.append((at, "spool"))
        # Delta goes negative: the ghost (target) falls behind, or the wheel delta crosses zero.
        x0 = b.get("ghostXFrom", prev.get("ghostX", 0) if prev else b.get("ghostX", 0))
        if b.get("ghostCar") and b.get("ghostZ", -2.7) != 0 and x0 >= 0 > b.get("ghostX", 0):
            at = beat_t0 + b.get("ghostMoveDelaySec", 0.3) + 0.3
            place(sfx, beeps([1568.0, 1568.0], step=0.12, tone=0.07), at, -21 + g)
            events.append((at, "warn"))
        vd = b.get("vscDelta")
        if vd and len(vd) == 2 and vd[0] >= 0 > vd[1]:
            s0, s1 = (b.get("vscDeltaSec") or [0.0, t["end"] - t["start"]])[:2]
            u = np.linspace(0, 1, 400)
            k = u * u * (3 - 2 * u)
            cross = u[np.argmax(vd[0] + (vd[1] - vd[0]) * k < 0)]
            at = beat_t0 + s0 + (s1 - s0) * float(cross)
            place(sfx, beeps([1568.0, 1568.0], step=0.12, tone=0.07), at, -21 + g)
            events.append((at, "warn"))

        # Ground effect (episode 6+), mirroring getGroundState in lib/timeline.ts.
        def from_flag(key: str, from_key: str) -> bool:
            if from_key in b:
                return bool(b[from_key])
            return bool(prev.get(key)) if prev is not None else bool(b.get(key))

        length = (t["endFrame"] - t["startFrame"]) / fps
        sucks = []
        if b.get("pressureMap") and not from_flag("pressureMap", "pressureMapFrom"):
            sucks.append(b.get("pressureDelaySec", 0.15))
        if b.get("downforceArrows") and not from_flag("downforceArrows", "downforceArrowsFrom"):
            sucks.append(b.get("arrowsDelaySec", 0.15))
        ride_from = b.get("rideHeightFrom", prev.get("rideHeight", 50) if prev else b.get("rideHeight", 50))
        if ride_from - b.get("rideHeight", 50) >= 15:
            sucks.append(b.get("rideDelaySec", 0.1))
        last = -9.0
        for at_local in sorted(sucks):
            if at_local - last < 0.3:
                continue
            last = at_local
            at = beat_t0 + at_local - 0.48  # the whump lands on the moment
            place(sfx, suck(), at, -17 + g)
            events.append((at + 0.48, "suck"))
        if bool(b.get("xray")) != from_flag("xray", "xrayFrom"):
            at = beat_t0 + b.get("xrayDelaySec", 0.15)
            place(sfx, holo_sweep(0.7, rising=bool(b.get("xray"))), at, -19 + g)
            events.append((at, "xray"))
        if b.get("stall") and not from_flag("stall", "stallFrom"):
            at = beat_t0 + b.get("stallDelaySec", 0.1)
            place(sfx, sputter(), at, -18 + g)
            place(sfx, beeps([1568.0, 1175.0], step=0.12, tone=0.07), at + 0.05, -21 + g)
            events.append((at, "sputter"))
            events.append((at + 0.05, "warn"))
        contacts = porpoise_contacts(b, length)
        for k, c in enumerate(contacts):
            at = beat_t0 + c
            place(sfx, thump(), at, -15 + g)
            place(sfx, crackle(0.45, density=420, seed=i * 50 + k), at, -21 + g)
            events.append((at, "thump"))
        if b.get("sparks"):
            place(sfx, crackle(length, density=520, bursty=True, seed=900 + i), beat_t0 + 0.04, -22 + g)
            events.append((beat_t0 + 0.04, "sparks"))
        if b.get("floorFlat") and not from_flag("floorFlat", "floorFlatFrom"):
            at = beat_t0 + b.get("floorFlatDelaySec", 0.2)
            place(sfx, spool(340.0, 150.0, 0.9), at, -24 + g)
            events.append((at, "servo"))
        if b.get("plankWarn"):
            at = beat_t0 + b.get("plankWarnDelaySec", 0.2)
            place(sfx, beeps([1568.0, 1568.0, 1568.0], step=0.11, tone=0.06), at, -21 + g)
            events.append((at, "warn"))

    gain = duck_curve(vo_bus.mean(axis=1), args.duck_db)[:, None]
    mix = vo_bus + sfx * gain

    music_bus = np.zeros_like(mix)
    music_path = Path(args.music)
    if music_path.exists() and not args.no_music:
        music = load_audio(music_path, SR, 2)
        reps = int(np.ceil(n / len(music)))
        music = np.tile(music, (reps, 1))[:n]
        fade = np.clip(np.arange(n) / (0.05 * SR), 0, 1) * np.clip((n - np.arange(n)) / (1.2 * SR), 0, 1)
        # level the bed against the voice, whatever loudness the track was generated at
        vo_level, mus_level = active_rms_db(vo_bus.mean(axis=1)), active_rms_db(music.mean(axis=1))
        trim = args.music_db - (mus_level - vo_level)
        music_gain = duck_curve(vo_bus.mean(axis=1), args.music_duck_db, attack=0.06, release=0.5)[:, None]
        music_bus = music * fade[:, None] * music_gain * db(trim)
        mix += music_bus
        rel = music_path.relative_to(ROOT) if music_path.is_relative_to(ROOT) else music_path
        print(f"[mix] music bed: {rel} ({args.music_db:+.0f} dB vs voice, {args.music_db + args.music_duck_db:+.0f} dB under speech)")

    peak = float(np.max(np.abs(mix)))
    if peak > 0.98:
        mix *= 0.98 / peak

    import soundfile as sf

    out = Path(args.out)
    tmp_wav = out.with_name("_mix_premaster.wav")
    sf.write(tmp_wav, mix.astype(np.float32), SR, subtype="FLOAT")
    if args.keep_stems:
        stems = out.parent / "stems"
        stems.mkdir(exist_ok=True)
        sf.write(stems / "sfx.wav", (sfx * gain).astype(np.float32), SR, subtype="FLOAT")
        sf.write(stems / "voice.wav", vo_bus.astype(np.float32), SR, subtype="FLOAT")
        sf.write(stems / "music.wav", music_bus.astype(np.float32), SR, subtype="FLOAT")
    measured = loudnorm_encode(tmp_wav, out)
    tmp_wav.unlink()

    kinds: dict[str, int] = {}
    for _, k in events:
        kinds[k] = kinds.get(k, 0) + 1
    print(f"[mix] {len(events)} SFX events: " + ", ".join(f"{k} x{v}" for k, v in sorted(kinds.items())))
    print(f"[mix] pre-master {float(measured['input_i']):.1f} LUFS -> -14 LUFS; wrote {out.relative_to(ROOT)} ({total:.2f}s)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
