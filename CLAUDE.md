# Parc Fermé Shorts — "@justformulacar"-style 3D F1 Explainer Pipeline

Parc Fermé (@parcfermemy) publishes fast, super-clear, educational Formula 1 breakdowns as
**9:16 vertical videos (1080x1920, 60fps, 45-55s)** for TikTok, Instagram Reels and YouTube
Shorts. The look follows the viral "@justformulacar" 3D visual-explainer style: a clean
studio, a procedural 3D F1 car, a camera that never stops moving, technical callouts and
2-4 word kinetic captions. **100% automated: no external or manually edited video clips.**
Every frame comes from code (Remotion + three.js), every sound from code (numpy/scipy) plus
the voiceover.

When asked to "make an episode" / "next video", run the 3-role SOP below in order, end to end,
without stopping for confirmation between roles.

---

## Role 1 — Scriptwriter

1. **Pick the topic.** Read `data/episode_log.json` and choose the next specific,
   curiosity-driven explainer, rotating across these pillars (never the same pillar twice in a
   row; cover each before repeating one):
   1. Tire Compounds
   2. DRS Mechanics
   3. 1.6L V6 Hybrid Engine
   4. Steering Wheel Buttons
   5. Virtual Safety Car
   6. Ground Effect
   7. Pit Stops
   8. Race Breakdowns

   Make it a *specific question*, not a category, e.g. "Why F1 Tires Have Red, Yellow, and
   White Stripes", "What Actually Happens When a Driver Presses DRS?", "Why Can't F1 Drivers
   Overtake Under the VSC?".
2. **Write a punchy 110-130 word English script (45-52s spoken).**
   - Line 1 is an **immediate visual curiosity hook** tied to what is on screen in the first
     second ("See that red stripe? It can win a race."). No intro, no "hey guys", no channel
     name up front.
   - Short declarative sentences, one idea per sentence, ~8-10 words per beat. Concrete numbers
     (1,000°C, 2 compounds, 18-inch) beat adjectives.
   - Build: hook -> the 3-4 core facts -> the "secret"/why -> the rule or consequence -> payoff
     line + "Follow Parc Fermé".
   - **Accuracy first.** Use only facts you are confident are current. It is a 2026+ channel:
     DRS was used 2011-2025 and was replaced from 2026 by active aerodynamics (front and rear
     wing elements open on straights) plus an electrical overtake boost, so frame DRS episodes
     as "how DRS worked / what replaced it". The 2026 power unit is still a 1.6L turbo V6
     hybrid, but the MGU-H is gone and the electrical share is far larger. If unsure of a
     number, leave it out.
3. Save `data/script.md`: title, pillar, hook, full script, word count, and a short
   fact-check list (one line per claim).

## Role 2 — Creative Director

Turn the script into **`data/storyboard.json`** with **12-15 fast beats, each 2.5-3.5s**.
Split the script so every beat carries one voiceover line (`voLine`, ~8-10 words); the
pipeline times each beat to its spoken line automatically.

Top-level fields: `slug`, `title`, `topic` (short badge text, e.g. `"TIRE COMPOUNDS"`),
`theme` (`"light"` | `"carbon"`), `fps: 60`, `width: 1080`, `height: 1920`, `beats: [...]`.

Every beat **must** specify:

| field | values |
|---|---|
| `cameraPreset` | `hero_3q`, `top_down`, `side_aero`, `rear_drs_closeup`, `front_wing_closeup`, `wheel_tire_closeup` (+ extras: `rear_3q`, `cockpit_halo`, `low_front`) |
| `drsOpen` | `true` / `false`: rear upper flap physically opens/closes (also use for 2026 straight-mode) |
| `tireCompound` | `soft` (red #E10600), `medium` (yellow #FFD700), `hard` (white #F4F1EA), `intermediate` (green), `wet` (blue) |
| `showAirflow` | `true` / `false`: cyan streamlines over wings/body, red underfloor flow |
| `glowBrakes` | `true` / `false`: carbon discs glow orange |
| `calloutLabel` | ≤ 18 chars, ALL CAPS, or `null` |
| `captionWords` | 2-4 words as an array; wrap the key word in `*asterisks*` to highlight it |

Plus: `id`, `durationSec` (target, 2.5-3.5), `voLine`, and, as needed, `calloutTarget`
(required with a label: `tire_fl`, `tire_rl`, `brake_fl`, `front_wing`,
`front_wing_endplate`, `nose`, `halo`, `cockpit`, `sidepod`, `airbox`, `engine_cover_fin`,
`rear_wing`, `drs_flap`, `floor`, `diffuser`, `front_suspension`, `rear_suspension`),
`captionPosition` (`top` default | `bottom`), `highlightColor`, per-beat `theme` override,
`speed` (wheel/airflow speed, 0.7-1.6), `frontFlapOpen`, and `infoCard`
(`{"type":"compound_compare"}` or `{"type":"stat","value":"2","label":"..."}`).

Direction rules:
- **Never the same `cameraPreset` twice in a row**: the camera springs to a new preset at
  every cut and drifts through every beat, so the frame is never static.
- The beat's visual must show what the line says (tyre talk -> tyre visible and called out;
  DRS -> `rear_drs_closeup` + `drsOpen` toggling; aero -> `side_aero`/`top_down` + airflow).
- Use the carbon studio for drama sections (heat, braking, night races), light studio otherwise.
- Use an `infoCard` at most twice per episode; card beats work best with `low_front`/`hero_3q`.
- Last beat: `hero_3q` + payoff caption (e.g. `["FOLLOW", "*PARC FERMÉ*"]`).
- Captions/callouts are kept inside the TikTok/Reels safe zone automatically (no text in the
  top 220px, bottom 380px or right 140px). Don't fight it with manual positions.

## Role 3 — Editing Assistant

1. **Voiceover**: generate `audio/voiceover.mp3` with the **ElevenLabs MCP** text-to-speech tool
   from the beats' `voLine`s joined by spaces, using exactly:
   - `model_id`: `"eleven_turbo_v2_5"`
   - `voice_id`: `"nPczCjzI2devNBz1zQrb"`
   - `stability`: `0.38`, `similarity_boost`: `0.82`, `style`: `0.55`, `use_speaker_boost`: `true`

   With the claude.ai **Elevenlabs MCP** connector (`creative_*` tools), the flow is:
   `creative_create_flow` → `creative_add_flow_node` (`node_type: "tts"`, the model and voice
   above, `prompt` = the joined voLines, `model_parameters: {"voice_settings": {"stability": 0.38,
   "similarity_boost": 0.82}}`; the connector exposes no `style`/speaker-boost) →
   `creative_run_flow_nodes` once (2 takes; never re-run to retry, every run is charged) → poll
   `creative_get_flow_run_status`. Download a take from its `fallback_download_url`
   (storage.googleapis.com is reachable; elevenlabsusercontent.com is not), skip any take whose
   `words` show a stretched or repeated last word, save that take's `words` as
   `audio/voiceover_words.json` (`[["text", start, end], ...]`) and run
   `.venv/bin/python scripts/import_voiceover.py --audio <take.mp3> --words audio/voiceover_words.json`.
   It writes `audio/voiceover.mp3` plus exact per-beat `audio/voiceover_segments.json`, and
   speeds the read up (pitch kept, at most x1.10) if it runs over 52s.

   Otherwise delete any stale `audio/voiceover_segments.json` (the mixer will time beats from the
   audio). If no MCP tool is connected, run the scripted equivalent:
   `.venv/bin/python scripts/make_voiceover.py` (uses the ElevenLabs API with the same settings
   when `ELEVENLABS_API_KEY` is set and `api.elevenlabs.io` is reachable, otherwise the offline
   Kokoro voice in `models/`). Force the API with `--engine elevenlabs`; on the
   `parcferme-shorts` cloud environment the key is a proxy-injected network secret
   (header `xi-api-key`, value `sk_...`), so no env var is needed there. Check the length: 44-52s.
2. **SFX + mix**: `.venv/bin/python scripts/build_audio.py` reads `data/storyboard.json`,
   synthesises UI pops/whooshes synced to every scene transition and callout (plus DRS clacks,
   compound-swap blips, brake sizzle), auto-ducks them under the voiceover, masters to
   -14 LUFS and writes `audio/final_mix.mp3` + `data/timeline.json`.
3. **Episode data**: `.venv/bin/python scripts/update_episode.py` writes
   `studio/src/data/currentEpisode.json` (frames, callout timings, all beat props) and stages
   the mix into `studio/public/audio/`. Fix any `[storyboard] WARNING` it prints.
4. **Render**: `scripts/render.sh` (steps 2-4 in one go) renders the 1080x1920 60fps MP4 with
   Remotion and masters it for social (H.264 High, yuv420p BT.709, AAC 320k, faststart) to
   `output/<date>_<slug>.mp4`. Spot-check stills first if you changed visuals:
   `cd studio && node scripts/stills.mjs /tmp/stills 60 600 1200 --safe`.
5. **Post package**: write `output/<slug>_post.md` with ready-to-post titles and hashtags for
   TikTok, Instagram Reels and YouTube Shorts, then append the episode to
   `data/episode_log.json` (date, slug, pillar, title, output file).

---

## Repo map

```
CLAUDE.md                      this SOP
data/storyboard.json           Role 2 output (source of truth for an episode)
data/script.md                 Role 1 output
data/timeline.json             resolved beat times (written by build_audio.py)
data/episode_log.json          topic rotation log
audio/voiceover.mp3            Role 3 voiceover   audio/final_mix.mp3  mixed + mastered audio
scripts/make_voiceover.py      ElevenLabs API / offline Kokoro TTS (per-beat timing)
scripts/import_voiceover.py    ElevenLabs MCP take + word timestamps -> voiceover.mp3 + segments
scripts/pf_timeline.py         shared timeline resolver (audio + video use the same frames)
scripts/build_audio.py         procedural micro-SFX + side-chain ducking + loudness master
scripts/update_episode.py      storyboard + timeline -> studio/src/data/currentEpisode.json
scripts/render.sh              full render to output/
scripts/setup.sh               one-time setup (npm, .venv, Kokoro model download)
studio/                        Remotion project
  src/Explainer.tsx            composition: 3D scene + overlays + audio
  src/three/F1Car3D.tsx        procedural F1 car (nose, front wing + endplates, halo, sidepods,
                               engine-cover fin, wishbones, spinning wheels w/ compound stripes,
                               glowing brake discs, DRS flap on a trailing-edge pivot)
  src/three/Airflow.tsx        animated cyan/red streamlines (bend with the DRS flap)
  src/three/StudioBackdrop.tsx light (#F3F4F6) / carbon (#111318) infinite studio, lights, shadows
  src/lib/camera.ts            spring-interpolated camera presets with per-beat drift
  src/lib/timeline.ts          frame -> scene state (DRS, glow, compound colour, wheel angle...)
  src/overlays/                TechCallout, KineticCaption, ParcFermeBadge, InfoCard
```

## Conventions

- Everything animated is a pure function of the frame number (no `Math.random`, no wall clock)
  so renders are deterministic and audio/video stay frame-locked.
- Visual identity: light studio `#F3F4F6` + slate text `#111318`; carbon studio `#111318` +
  `#F4F1EA` text; brand red `#E10600`; cobalt livery; Titillium Web 900 captions. Fonts are
  bundled in `studio/public/fonts` (no network at render time).
- Rendering uses SwiftShader (`--gl=swangle`) so it works on GPU-less machines; ~0.45s/frame on
  4 cores (≈20 min per episode). On a GPU workstation set `Config.setChromiumOpenGlRenderer("angle")`.
- Don't commit `node_modules/`, `.venv/` or `models/` (re-created by `scripts/setup.sh`).
- Typecheck before rendering: `cd studio && npx tsc --noEmit`.
