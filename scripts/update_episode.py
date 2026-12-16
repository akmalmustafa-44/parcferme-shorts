#!/usr/bin/env python3
"""Merge data/storyboard.json + data/timeline.json into studio/src/data/currentEpisode.json
and stage the final mix for Remotion (studio/public/audio/final_mix.mp3).

Run after build_audio.py (which writes data/timeline.json). Without a timeline/mix it
falls back to the storyboard's target durations so the video can be previewed silently.
"""
from __future__ import annotations

import argparse
import json
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pf_timeline import ROOT, describe, resolve_timeline  # noqa: E402

BEAT_FIELDS = [
    "cameraPreset", "drsOpen", "tireCompound", "showAirflow", "glowBrakes", "calloutLabel", "calloutTarget",
    "captionWords", "captionPosition", "highlightColor", "theme", "speed", "frontFlapOpen", "infoCard", "voLine",
    "drsOpenFrom", "frontFlapOpenFrom", "flapDelaySec",
    "heroWheel", "heroWheelFrom", "wheelLift", "wheelMoveDelaySec", "wheelLiftDelaySec", "wheelPress", "wheelPressSec",
    "wheelDisplay", "calloutDy",
    "vscDelta", "vscDeltaSec", "speedFrom", "speedDelaySec", "lightPanel", "lightPanelFrom", "panelDelaySec",
    "ghostCar", "ghostCarFrom", "ghostDelaySec", "ghostOutSec", "ghostX", "ghostXFrom", "ghostZ", "ghostMoveDelaySec",
    "packCars", "packGap", "packDelaySec", "showGaps",
    "xray", "xrayFrom", "xrayDelaySec", "tunnelFlow", "tunnelFlowFrom", "tunnelDelaySec", "stall", "stallFrom",
    "stallDelaySec", "pressureMap", "pressureMapFrom", "pressureDelaySec", "downforceArrows", "downforceArrowsFrom",
    "arrowsDelaySec", "rideHeight", "rideHeightFrom", "rideDelaySec", "showRideGauge", "porpoise", "porpoiseSec",
    "porpoiseDelaySec", "porpoisePeriodSec", "sparks", "floorFlat", "floorFlatFrom", "floorFlatDelaySec", "plankWarn",
    "plankWarnDelaySec",
    "speedEaseSec", "tireSwapDelaySec", "pitBox", "pitLane", "crewIn", "crewInFrom", "crewDelaySec", "jacks", "jacksFrom", "jacksDelaySec",
    "jackRearDelaySec", "jacksDownSec", "tyres", "tyresFrom", "tyresDelaySec", "newCompound", "gunChecksSec",
    "pitLight", "pitLightFrom", "pitLightDelaySec", "crewSpot", "crewSpotSec", "pitTimer", "rival", "rivalX",
    "rivalXFrom", "rivalZ", "rivalMoveDelaySec", "rivalCompound",
]
REQUIRED = ["cameraPreset", "drsOpen", "tireCompound", "showAirflow", "glowBrakes", "calloutLabel", "captionWords"]
CAMERAS = {"hero_3q", "top_down", "side_aero", "rear_drs_closeup", "front_wing_closeup", "wheel_tire_closeup",
           "rear_3q", "cockpit_halo", "low_front",
           # Episode 4+: driver POV, cockpit, orbit, front-left hero and steering-wheel close-ups.
           "pov_cockpit", "cockpit_top", "orbit_high", "hero_left_low", "wheel_face", "wheel_orbit", "wheel_top",
           "wheel_back", "wheel_under", "wheel_macro", "wheel_3q_left", "wheel_3q_right", "wheel_dutch", "wheel_side",
           "wheel_hub",
           # Episode 5+: race-situation angles (LED light panel, ghost lane, rivals ahead).
           "panel_hook", "chase_high", "nose_ground", "twin_lanes", "cockpit_shoulder", "lanes_top",
           "cockpit_shoulder_left", "tcam", "helicopter", "gap_tele", "rear_low_center", "sweep_low", "pack_front",
           "panel_low", "finale_wide",
           # Episode 6+: ground-effect angles (floor level, glass floor from below, X-ray, diffuser, sparks).
           "suck_hook", "under_glass", "xray_high", "tunnel_mouth", "ground_side_tele", "crane_high", "diffuser_low",
           "ride_gauge", "under_rear", "porpoise_tele", "chase_bounce", "spark_rear_low", "plank_macro", "xray_side",
           "finale_crane",
           # Episode 7+: pit stop (box, crew, jacks, wheel guns, release light, pit lane).
           "pit_hook", "limiter_cam", "pitlane_low", "box_top", "jack_side", "corner_three", "nut_macro",
           "front_axle_high", "box_rear_high", "gantry_low", "release_chase", "compound_rear", "undercut_side",
           "finale_pit"}
WHEEL_CAMERAS = {c for c in CAMERAS if c.startswith("wheel_")}
COMPOUNDS = {"soft", "medium", "hard", "intermediate", "wet"}
PANEL_MODES = {"vsc", "sc", "green", "yellow", "red", "off", None}


def validate(sb: dict) -> list[str]:
    problems = []
    beats = sb.get("beats", [])
    if not 12 <= len(beats) <= 15:
        problems.append(f"expected 12-15 beats, got {len(beats)}")
    for b in beats:
        for k in REQUIRED:
            if k not in b:
                problems.append(f"beat {b.get('id')}: missing {k}")
        if b.get("cameraPreset") not in CAMERAS:
            problems.append(f"beat {b.get('id')}: unknown cameraPreset {b.get('cameraPreset')}")
        if b.get("tireCompound") not in COMPOUNDS:
            problems.append(f"beat {b.get('id')}: unknown tireCompound {b.get('tireCompound')}")
        words = b.get("captionWords") or []
        n_words = sum(len(w.strip("*").split()) for w in words if w not in {"=", "&", "+"})
        if not 1 <= n_words <= 4:
            problems.append(f"beat {b.get('id')}: captionWords should be 2-4 words, got {words}")
        if b.get("calloutLabel") and not b.get("calloutTarget"):
            problems.append(f"beat {b.get('id')}: calloutLabel needs a calloutTarget")
        for k in ("lightPanel", "lightPanelFrom"):
            if b.get(k) not in PANEL_MODES:
                problems.append(f"beat {b.get('id')}: unknown {k} {b.get(k)!r}")
        if b.get("calloutTarget") == "ghost_car" and not (b.get("ghostCar") or b.get("ghostCarFrom")):
            problems.append(f"beat {b.get('id')}: ghost_car callout but no ghostCar in this beat")
        ride = b.get("rideHeight")
        if ride is not None and not 9 <= ride <= 80:
            problems.append(f"beat {b.get('id')}: rideHeight {ride} mm outside 9-80 (plank is 10 mm thick)")
        if (b.get("porpoise") or b.get("porpoiseSec")) and (ride or 50) > 20:
            problems.append(f"beat {b.get('id')}: porpoising with rideHeight {ride or 50} mm: the plank won't hit the track")
        if b.get("cameraPreset") in WHEEL_CAMERAS and not b.get("heroWheel"):
            problems.append(f"beat {b.get('id')}: {b.get('cameraPreset')} frames the hero wheel; set heroWheel: true")
    for a, b in zip(beats, beats[1:]):
        if a.get("cameraPreset") == b.get("cameraPreset"):
            problems.append(f"beats {a['id']}->{b['id']}: same cameraPreset twice in a row (frame would feel static)")
    return problems


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--storyboard", default=str(ROOT / "data" / "storyboard.json"))
    ap.add_argument("--timeline", default=str(ROOT / "data" / "timeline.json"))
    ap.add_argument("--mix", default=str(ROOT / "audio" / "final_mix.mp3"))
    ap.add_argument("--out", default=str(ROOT / "studio" / "src" / "data" / "currentEpisode.json"))
    ap.add_argument("--silent", action="store_true", help="ignore audio; use storyboard durations")
    args = ap.parse_args()

    sb = json.loads(Path(args.storyboard).read_text())
    for p in validate(sb):
        print(f"[storyboard] WARNING: {p}")

    tl_path = Path(args.timeline)
    mix = Path(args.mix)
    if args.silent or not tl_path.exists() or not mix.exists():
        timeline = resolve_timeline(sb, None)
        audio_file = None
        if not args.silent:
            print("[episode] no timeline/mix found -> silent preview timing from storyboard durations")
    else:
        timeline = json.loads(tl_path.read_text())
        if [b["id"] for b in timeline["beats"]] != [b["id"] for b in sb["beats"]]:
            print("[episode] ERROR: timeline.json does not match storyboard beats; re-run build_audio.py")
            return 1
        public_audio = ROOT / "studio" / "public" / "audio"
        public_audio.mkdir(parents=True, exist_ok=True)
        shutil.copy2(mix, public_audio / "final_mix.mp3")
        audio_file = "audio/final_mix.mp3"

    beats = []
    for b, t in zip(sb["beats"], timeline["beats"]):
        beat = {"id": b["id"], "startFrame": t["startFrame"], "endFrame": t["endFrame"], "calloutFrame": t["calloutFrame"]}
        for k in BEAT_FIELDS:
            if k in b:
                beat[k] = b[k]
        beats.append(beat)

    episode = {
        "slug": sb["slug"],
        "title": sb["title"],
        "topic": sb.get("topic", ""),
        "fps": timeline["fps"],
        "width": sb.get("width", 1080),
        "height": sb.get("height", 1920),
        "durationInFrames": timeline["durationInFrames"],
        "theme": sb.get("theme", "light"),
        "audioFile": audio_file,
        "beats": beats,
    }
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(episode, indent=2, ensure_ascii=False) + "\n")
    print(describe(timeline, sb))
    shown = out.relative_to(ROOT) if out.resolve().is_relative_to(ROOT) else out
    print(f"[episode] wrote {shown} ({episode['durationInFrames']} frames @ {episode['fps']}fps, audio={audio_file})")
    secs = timeline["totalSec"]
    if not 45 <= secs <= 55:
        print(f"[episode] WARNING: runtime {secs:.1f}s is outside the 45-55s target")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
