#!/usr/bin/env bash
set -euo pipefail
dir=app/build/generated/vocalModel
mkdir -p "$dir"
target="$dir/vosk-model-small-pt-0.3.zip"
hash=6e1ce909032e1afa7a88e68a3d628ecafff302bdf195befab308826c395e93b7
if ! printf '%s  %s\n' "$hash" "$target" | sha256sum -c --status; then
  curl --fail --location --retry 1 --max-time 180 https://alphacephei.com/vosk/models/vosk-model-small-pt-0.3.zip -o "$target.tmp"
  printf '%s  %s\n' "$hash" "$target.tmp" | sha256sum -c
  mv "$target.tmp" "$target"
fi
printf '%s  %s\n' "$hash" "$target" | sha256sum -c
python3 - "$target" <<'PY'
import sys,zipfile
with zipfile.ZipFile(sys.argv[1]) as z:
    assert z.testzip() is None
    assert 'vosk-model-small-pt-0.3/am/final.mdl' in z.namelist()
PY
