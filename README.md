# Parc Fermé Shorts

Fully automated 9:16 (1080x1920, 60fps) 3D Formula 1 explainer Shorts for @parcfermemy:
procedural three.js F1 car rendered with Remotion, kinetic captions, technical callouts,
procedural SFX and an auto-ducked voiceover mix. No external video clips.

```bash
scripts/setup.sh          # once: npm deps, .venv, offline TTS model
scripts/render.sh         # storyboard + voiceover -> output/<date>_<slug>.mp4
scripts/render.sh --tts   # regenerate the voiceover first
```

The production workflow (Scriptwriter → Creative Director → Editing Assistant) lives in
[CLAUDE.md](CLAUDE.md). Preview interactively with `cd studio && npm run studio`.

Requirements: Node 20+, Python 3.11+, ffmpeg. Remotion is free for individuals and companies
of up to 3 people; larger teams need a Remotion company license.
