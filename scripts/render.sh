#!/usr/bin/env bash
# Parc Fermé one-command pipeline (Role 3, after the voiceover exists):
#   build_audio.py -> update_episode.py -> Remotion render -> social master MP4 in output/
#
#   scripts/render.sh            # uses existing audio/voiceover.mp3
#   scripts/render.sh --tts      # (re)generate the voiceover with scripts/make_voiceover.py first
#   CONCURRENCY=2 scripts/render.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
PY="$ROOT/.venv/bin/python"

if [[ "${1:-}" == "--tts" || ! -f audio/voiceover.mp3 ]]; then
  echo "==> voiceover"
  "$PY" scripts/make_voiceover.py
fi

echo "==> SFX + mix"
"$PY" scripts/build_audio.py

echo "==> episode data"
"$PY" scripts/update_episode.py

SLUG="$("$PY" -c 'import json;print(json.load(open("data/storyboard.json"))["slug"])')"
STAMP="$(date +%Y-%m-%d)"
mkdir -p output
RAW="$ROOT/output/.raw_${SLUG}.mp4"
OUT="$ROOT/output/${STAMP}_${SLUG}.mp4"

echo "==> render (Remotion, 1080x1920 @ 60fps)"
(cd studio && npx remotion render src/index.ts Explainer "$RAW" \
  --concurrency="${CONCURRENCY:-4}" --audio-bitrate=320k --log=error)

echo "==> social master (H.264 High, yuv420p BT.709, AAC 48k, faststart)"
ffmpeg -v error -y -i "$RAW" \
  -vf "scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuv420p" \
  -c:v libx264 -preset slow -crf 17 -profile:v high -level:v 4.2 -r 60 \
  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -color_range tv \
  -c:a aac -b:a 320k -ar 48000 -movflags +faststart "$OUT"
rm -f "$RAW"

ffprobe -v error -select_streams v:0 -show_entries stream=width,height,r_frame_rate,pix_fmt \
  -show_entries format=duration,size -of default=nw=1 "$OUT"
echo "==> done: $OUT"
