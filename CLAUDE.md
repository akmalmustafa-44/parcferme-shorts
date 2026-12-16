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
| `cameraPreset` | car: `hero_3q`, `top_down`, `side_aero`, `rear_drs_closeup`, `front_wing_closeup`, `wheel_tire_closeup`, `rear_3q`, `cockpit_halo`, `low_front`, `pov_cockpit` (driver's eye), `cockpit_top`, `orbit_high` (fast high orbit), `hero_left_low`; steering wheel (needs `heroWheel: true`): `wheel_face`, `wheel_orbit`, `wheel_top`, `wheel_back`, `wheel_under`, `wheel_macro` (screen), `wheel_3q_left`, `wheel_3q_right`, `wheel_dutch` (tilted), `wheel_side`, `wheel_hub`; race situation (episode 5+, around the LED panel / ghost lane / rivals ahead): `panel_hook` (long lens from behind, panel up ahead), `sweep_low`, `chase_high`, `nose_ground` (head-on at floor level), `twin_lanes`, `cockpit_shoulder` / `cockpit_shoulder_left` (over the driver's shoulder onto the wheel screen), `lanes_top`, `tcam` (onboard above the airbox), `helicopter`, `gap_tele`, `rear_low_center`, `pack_front`, `panel_low`, `finale_wide`; ground effect / underfloor (episode 6+): `suck_hook` (low front 3/4, arrows pushing down), `under_glass` (looking up through a glass floor; `under` cams may go below the studio floor), `xray_high`, `tunnel_mouth` (into the Venturi inlet), `ground_side_tele` (long lens at ground level), `crane_high`, `diffuser_low`, `ride_gauge` (low front 3/4 onto the ride-height gauge), `under_rear` (from below, rear), `porpoise_tele`, `chase_bounce` (shaky chase), `spark_rear_low`, `plank_macro` (under the plank), `xray_side` (side X-ray of the tunnel profile), `finale_crane`; pit stop (episode 7+, around the pit box and crew): `pit_hook` (high front 3/4 on the whole stop), `limiter_cam` (over the driver onto the PIT LIMITER screen), `pitlane_low`, `box_top` (straight down on the box), `jack_side`, `corner_three` (high over one corner's 3 crew), `nut_macro` (centre-lock nut), `front_axle_high` (head-on high: both front wheels at once), `box_rear_high`, `gantry_low` (up at the release light), `release_chase`, `compound_rear` (low rear 3/4 tyre close-up), `undercut_side` (from behind, rival in the next lane), `finale_pit` |
| `drsOpen` | `true` / `false`: rear upper flap physically opens/closes (also use for 2026 straight-mode) |
| `tireCompound` | `soft` (red #E10600), `medium` (yellow #FFD700), `hard` (white #F4F1EA), `intermediate` (green), `wet` (blue) |
| `showAirflow` | `true` / `false`: cyan streamlines over wings/body, red underfloor flow |
| `glowBrakes` | `true` / `false`: carbon discs glow orange |
| `calloutLabel` | ≤ 18 chars, ALL CAPS, or `null` |
| `captionWords` | 2-4 words as an array; wrap the key word in `*asterisks*` to highlight it |

Plus: `id`, `durationSec` (target, 2.5-3.5), `voLine`, and, as needed, `calloutTarget`
(required with a label: `tire_fl`, `tire_rl`, `brake_fl`, `front_wing`,
`front_wing_endplate`, `nose`, `halo`, `cockpit`, `sidepod`, `airbox`, `engine_cover_fin`,
`rear_wing`, `drs_flap`, `floor`, `diffuser`, `front_suspension`, `rear_suspension`, and on the
steering wheel `wheel_display`, `wheel_shift_lights`, `btn_pit`, `btn_radio`, `btn_drink`,
`btn_overtake`, `rotary_left`, `rotary_right`, `paddle_shift`, `paddle_clutch`, `wheel_grip`,
`wheel_hub`, on the scene props `light_panel`, `ghost_car`, `pack_gap`, and under the car `venturi`, `throat`, `underfloor`, `plank`, `skid`, `ride_height`, `low_pressure`, and in the pit `wheel_nut`, `wheel_gun`, `pit_crew`, `front_jack`, `rear_jack`, `pit_light`, `pit_box`, `rival_car`), `calloutDy` (px from the anchor to the label, + = below, when the auto route
lands on the subject in a close-up),
`captionPosition` (`top` default | `bottom`), `highlightColor`, per-beat `theme` override,
`speed` (wheel/airflow speed, 0.7-1.6), `frontFlapOpen`, `drsOpenFrom` / `frontFlapOpenFrom`
(flap state at the start of the beat, default the previous beat's: lets a flap open or shut on
screen, e.g. beat 1 snapping open), `flapDelaySec` (when the flaps move after the cut, default
~0.12s: time it to the word, e.g. "slams"; the clack SFX follows), and `infoCard`
(`{"type":"compound_compare"}`, `{"type":"stat","value":"2","label":"..."}` or
`{"type":"bar_compare","title":"...","bars":[{"label":"...","value":1.0,"color":"#..."}, ...]}`
for relative bars without numbers). `speedFrom` + `speedDelaySec` change the speed on screen
(e.g. 1.5 -> 0.42 on "slowed down", or a launch at the green; `speed` may go down to ~0.3 for a
crawl): the wheels and floor grid slow or launch, with an engine spool SFX; `speedEaseSec` makes it a
smooth ramp over that many seconds instead (braking into the box). `tireSwapDelaySec` times the
stripe colour change when `tireCompound` changes (time it to the word; `0` = hard cut, no flash/blip).

Steering-wheel fields (`studio/src/three/SteeringWheel3D.tsx`): `heroWheel` (the wheel flies
out of the cockpit and floats 3x size in front of the nose for the `wheel_*` presets; `false`
flies it back in) + `heroWheelFrom`, `wheelMoveDelaySec`; `wheelPress` (list of `btn_radio`,
`btn_drink`, `btn_neutral`, `btn_pit`, `btn_overtake`, `btn_mark`, `rotary_left`,
`rotary_right`, `paddle_shift` (each pull upshifts the gear on the screen), `paddle_clutch`
(1st pull holds, 2nd releases), `shift_lights` (LEDs hit full and flash), `quick_release`
(column slides off the hub), or silent `cue_warning`) with `wheelPressSec` (beat-local seconds,
time each to its word: build_audio.py adds a matching click/clack); `wheelDisplay` (`gear`,
`dash`, `pit`, `radio`, `drink`, `bbal`, `diff`, `overtake`; default follows the last press);
`wheelLift` (+ `wheelLiftDelaySec`) lifts the wheel off in the cockpit. `wheelDisplay: "vsc"` shows
the VSC banner and a live delta, set with `vscDelta: [from, to]` (+ green = safe, - flashes red)
over `vscDeltaSec: [start, end]`.

Race-situation fields (`studio/src/lib/trackSpec.ts`; any pillar can use them: VSC, safety car,
pit stops, race breakdowns): `lightPanel` (`vsc`, `sc`, `green`, `yellow`, `red`, `off`; absent
hides the trackside LED marshal panel, which pops in and out) + `lightPanelFrom`, `panelDelaySec`
(switch it on the word, e.g. "green"; a chime follows); `ghostCar` (cyan hologram car: the
virtual car / target pace; it builds with a scan sweep) + `ghostCarFrom`, `ghostDelaySec`,
`ghostOutSec` (dissolve again mid-beat), `ghostX` (metres ahead of the real car, - = behind, which
turns it red: "too fast") + `ghostXFrom`, `ghostMoveDelaySec`, `ghostZ` (lane, default -2.7; 0 =
straight ahead in our lane); `packCars` (0-2 rival cars ahead in our lane, they slide in from
ahead or launch away) + `packGap` (m, default 9.5), `packDelaySec`; `showGaps` (measuring lines on
the floor between the cars, callout target `pack_gap`). The hologram reads best on carbon.

Ground-effect fields (`studio/src/lib/floorSpec.ts`, `studio/src/three/GroundFx.tsx`; floor, plank
and aero pillars): the car has a 2022-style Venturi floor (two tunnels, inlet fences, diffuser
strakes, plank with titanium skids). Every toggle below has a `...From` (state at the beat start,
default the previous beat's) and a delay: `xray` (+ `xrayDelaySec`: bodywork sweeps into a
see-through hologram so the tunnels show), `tunnelFlow` (+ `tunnelDelaySec`: cyan streaks racing
through the tunnels, fastest at the throat), `pressureMap` (+ `pressureDelaySec`: blue
low-pressure field on the ground under the car, stronger the lower it rides), `downforceArrows`
(+ `arrowsDelaySec`: red arrows slam down onto the car), `stall` (+ `stallDelaySec`: flow breaks
up and turns red, suction collapses), `rideHeight` (mm, 9-80, default 50; `rideHeightFrom` +
`rideDelaySec` drop or raise the car on screen), `showRideGauge` (gap bracket beside the floor),
`porpoise` (+ `porpoiseDelaySec`, `porpoisePeriodSec`) or exact `porpoiseSec: [..]` beat-local
hops (time them to "pops up"/"slams"; ride height <= 20 so the plank hits), `sparks` (titanium
showers on every contact plus a stream), `floorFlat` (+ `floorFlatDelaySec`: tunnels morph to
the flatter 2026 floor), `plankWarn` (+ `plankWarnDelaySec`: the plank pulses red).
build_audio.py adds suction whumps, X-ray sweeps, stall sputter + beeps, porpoise thumps,
spark crackle, a floor servo whirr and plank-warning beeps.

Pit-stop fields (`studio/src/lib/pitSpec.ts`, `studio/src/three/PitCrew.tsx`, `PitBox.tsx`; pit
stops, strategy, race breakdowns): `pitBox` (`arrive`: the box slides in as the car brakes, pair
with `speedFrom` + `speed: 0` + `speedEaseSec`; `parked`; `leave`: the car launches out, pair with
`speedFrom: 0`) draws the box lines, fast lane and the release-light gantry; `pitLane` draws only the
lane lines. `crewIn` (+ `crewInFrom`, `crewDelaySec`: 18 mechanics pounce from waiting spots: per
corner gunner / off-man / on-man, 2 jack men, 2 stabilisers, 2 front-wing men), `jacks` (+ `jacksFrom`,
`jacksDelaySec`, `jackRearDelaySec`, `jacksDownSec` = drop mid-beat; once the car is down the front jack
man swings his jack out of the car's path, and it starts clear in a `leave` beat or under a green / warn
light, so a released car never drives through it), `tyres` (`old` | `off` | `new`,
+ `tyresFrom`, `tyresDelaySec`: guns loosen, wheels come off, new ones slide on and tighten; corners
are staggered a few hundredths) with `newCompound` (old wheels use `tireCompound`), `gunChecksSec`
(4 beat-local times for the green "done" ticks), `pitLight` (`red` | `green` | `warn` (flashing) |
`off`, + `pitLightFrom`, `pitLightDelaySec`), `crewSpot` (`gun`, `off`, `on`, `jack`: red rings under
the front-right crew) + `crewSpotSec`, `pitTimer: [start, stop]` (stopwatch overlay), `rival` (a yellow
car in the next lane, + `rivalX` / `rivalXFrom` m ahead, `rivalZ`, `rivalMoveDelaySec`,
`rivalCompound`). A pit beat shows the old compound on the car, so the stripes never flash there.
Corner close-ups are crowded: shoot the crew from high (`corner_three`, `front_axle_high`) or macro.
build_audio.py adds wheel-gun bursts per corner, jack clunks and drop thuds, the crew pounce swish,
gun-check ticks, the release chime / unsafe-release buzzer, timer ticks, role pops, a launch tyre
chirp and the rival pass-by.

Direction rules:
- **Never the same `cameraPreset` twice in a row**: the camera springs to a new preset at
  every cut and drifts through every beat, so the frame is never static.
- The beat's visual must show what the line says (tyre talk -> tyre visible and called out;
  DRS -> `rear_drs_closeup` + `drsOpen` toggling; aero -> `side_aero`/`top_down` + airflow).
- Use the carbon studio for drama sections (heat, braking, night races), light studio otherwise.
- Use an `infoCard` at most twice per episode; card beats work best with `low_front`/`hero_3q`.
- **Vary the angles between episodes** (viewer feedback after episode 3: "nak view yang lain,
  taknak angle yang sama"): check the previous episode's presets in `data/storyboard.json`
  history / `data/episode_log.json` and lead with angles it did not use; add a new preset in
  `studio/src/lib/camera.ts` (+ `CAMERAS` in update_episode.py) when the topic needs one.
- Last beat: a wide car shot (`hero_3q`, `hero_left_low`, `orbit_high`, `finale_wide`, `finale_crane`, `finale_pit`) + payoff caption
  (e.g. `["FOLLOW", "*PARC FERMÉ*"]`).
- Captions/callouts are kept inside the TikTok/Reels safe zone automatically (no text in the
  top 220px, bottom 380px or right 140px). Don't fight it with manual positions.

## Role 3 — Editing Assistant

1. **Voiceover**: generate `audio/voiceover.mp3` with the **ElevenLabs MCP** text-to-speech tool
   from the beats' `voLine`s joined by spaces, using exactly:
   - `model_id`: `"eleven_turbo_v2_5"`
   - `voice_id`: `"jWKQ9ZMaw9ANaDZRrimc"` (Mike Mills - Commercial & Advertising; the channel
     voice since 2026-12-15, replacing Brian `nPczCjzI2devNBz1zQrb`)
   - `stability`: `0.38`, `similarity_boost`: `0.82`, `speed`: `1.05`, `style`: `0.55`,
     `use_speaker_boost`: `true`

   With the claude.ai **Elevenlabs MCP** connector (`creative_*` tools), the flow is:
   `creative_create_flow` → `creative_add_flow_node` (`node_type: "tts"`, the model and voice
   above, `prompt` = the joined voLines, `model_parameters: {"voice_settings": {"stability": 0.38,
   "similarity_boost": 0.82, "speed": 1.05}}`; the connector exposes no `style`/speaker-boost) →
   `creative_run_flow_nodes` once (2 takes; never re-run to retry, every run is charged) → poll
   `creative_get_flow_run_status`. Download a take from its `fallback_download_url`
   (storage.googleapis.com is reachable; elevenlabsusercontent.com is not), skip any take whose
   `words` show a stretched or repeated last word, save that take's `words` as
   `audio/voiceover_words.json` (`[["text", start, end], ...]`) and run
   `.venv/bin/python scripts/import_voiceover.py --audio <take.mp3> --words audio/voiceover_words.json`.
   It writes `audio/voiceover.mp3` plus exact per-beat `audio/voiceover_segments.json`. It
   shortens every silence over 0.32s (dead air between lines; the speech is untouched) and, if the
   read still runs over 53.5s, steps that limit down to 0.22s. It **never time-stretches the
   voice**: even a x1.02 rubberband stretch made Mike Mills sound brighter and higher (episode 2,
   fixed), so the read always plays at the natural ElevenLabs speed, like episode 1. If it still
   runs long, trim the script or pick the tighter take. Prefer the take with tighter natural
   pacing: fewer long gaps means less editing.

   Otherwise delete any stale `audio/voiceover_segments.json` (the mixer will time beats from the
   audio). If no MCP tool is connected, run the scripted equivalent:
   `.venv/bin/python scripts/make_voiceover.py` (uses the ElevenLabs API with the same settings
   when `ELEVENLABS_API_KEY` is set and `api.elevenlabs.io` is reachable, otherwise the offline
   Kokoro voice in `models/`). Force the API with `--engine elevenlabs`; on the
   `parcferme-shorts` cloud environment the key is a proxy-injected network secret
   (header `xi-api-key`, value `sk_...`), so no env var is needed there. Check the length: 44-53.5s (the video adds ~1s; keep it <= 55s).
2. **Music bed** (ElevenLabs Music via the same connector, after the voiceover so the length is
   known): in the same flow, `creative_add_flow_node` with `node_type: "music"`,
   `model_id: "eleven_music_v2_5"`, `model_parameters: {"duration_seconds": <video length + 2>,
   "instrumental": true, "lyrics_type": "instrumental"}` and a prompt like: "Original instrumental
   music bed for a fast Formula 1 tech explainer on YouTube Shorts. High-energy cinematic
   motorsport electronic at 128 BPM: punchy tight drums, deep pulsing synth bass, bright staccato
   synth arpeggios, subtle string stabs, whooshing risers. Sits under a male voiceover: no vocals,
   no busy lead melody. Starts instantly with an impact hit, steady driving groove, lands on a
   clean final hit at the end." Tune the mood to the topic (darker for heat/braking/night races).
   Never name or imitate the official F1 theme or any real artist. `creative_run_flow_nodes` once
   (4 variations, about 1,600 credits). Download them, prefer the one that starts hardest, has the
   least 1-4 kHz midrange (it masks the voice) and grooves the longest, then
   `.venv/bin/python scripts/fit_music.py --in <take.mp3>`: it detects the tempo, repeats whole
   bars before the outro so the final hit lands on the last line, and writes
   `audio/music_bed.mp3`. The models usually wind down 4-7s before the requested duration; that
   is what fit_music.py corrects.
3. **SFX + mix**: `.venv/bin/python scripts/build_audio.py` reads `data/storyboard.json`,
   synthesises UI pops/whooshes synced to every scene transition and callout (plus DRS clacks,
   compound-swap blips, brake sizzle, wheel clicks, LED-panel chimes, hologram sweeps, engine
   spools, delta warnings, the ground-effect and the pit-stop sounds), auto-ducks them under the voiceover, lays
   `audio/music_bed.mp3` (if present) 9 dB under the voice between lines and 14 dB under it while
   speaking (`--music-db`, `--music-duck-db`, `--no-music`), masters to -14 LUFS and writes
   `audio/final_mix.mp3` + `data/timeline.json`.
4. **Episode data**: `.venv/bin/python scripts/update_episode.py` writes
   `studio/src/data/currentEpisode.json` (frames, callout timings, all beat props) and stages
   the mix into `studio/public/audio/`. Fix any `[storyboard] WARNING` it prints.
5. **Render**: `scripts/render.sh` (steps 3-5 in one go) renders the 1080x1920 60fps MP4 with
   Remotion and masters it for social (H.264 High, yuv420p BT.709, AAC 320k, faststart) to
   `output/<date>_<slug>.mp4`. Spot-check stills first if you changed visuals:
   `cd studio && node scripts/stills.mjs /tmp/stills 60 600 1200 --safe`.
6. **Post package**: write `output/<slug>_post.md` with ready-to-post titles and hashtags for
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
audio/music_bed.mp3            fitted music bed   audio/voiceover_words.json  word timings of the take
scripts/make_voiceover.py      ElevenLabs API / offline Kokoro TTS (per-beat timing)
scripts/import_voiceover.py    ElevenLabs MCP take + word timestamps -> voiceover.mp3 + segments
scripts/fit_music.py           ElevenLabs music take -> audio/music_bed.mp3 fitted to the video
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
  src/three/SteeringWheel3D.tsx procedural steering wheel (live LCD, 15 shift LEDs, buttons,
                               rotaries, shift + clutch paddles, quick-release hub)
  src/three/wheelScreen.ts     canvas drawing for the wheel's LCD modes + face decal
  src/lib/wheelSpec.ts         wheel layout, cockpit/hero poses, wheel callout anchors
  src/three/LightPanel3D.tsx   trackside LED marshal panel (dot-matrix VSC / SC, green, yellow, red)
  src/three/hologram.ts        hologram shader for the ghost car (fresnel, scanlines, scan sweep)
  src/three/GapMarkers.tsx     floor measuring lines between our car and rivals ahead
  src/lib/trackSpec.ts         panel pose, ghost lane, rival spacing, prop callout anchors
  src/lib/floorSpec.ts         Venturi floor shape (tunnel roof profile, plank, skids), floor anchors
  src/three/underbody.ts       floor / fence / tunnel-glow geometry (+ flat 2026 morph target)
  src/three/GroundFx.tsx       tunnel-flow shader, pressure field, downforce arrows, sparks, ride gauge
  src/lib/pitSpec.ts           pit box layout, crew spots, jacks, gantry, wheel-swap kinematics, pit anchors
  src/three/PitCrew.tsx        IK mechanics, wheel guns, loose wheels, jacks, role rings, done ticks
  src/three/PitBox.tsx         box lines, fast-lane markings, release-light gantry
  src/three/Airflow.tsx        animated cyan/red streamlines (bend with the DRS flap)
  src/three/StudioBackdrop.tsx light (#F3F4F6) / carbon (#111318) infinite studio, lights, shadows
  src/lib/camera.ts            spring-interpolated camera presets with per-beat drift
  src/lib/timeline.ts          frame -> scene state (DRS, glow, compound colour, wheel angle...)
  src/overlays/                TechCallout, KineticCaption, ParcFermeBadge, InfoCard, PitTimer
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
