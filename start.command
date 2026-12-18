#!/bin/bash
# Ustaad — double-click to run on this Mac at http://localhost:8092
cd "$(dirname "$0")" || exit 1
PORT=8092
while lsof -i :$PORT >/dev/null 2>&1; do PORT=$((PORT+1)); done

# Python engine: a local venv with mediapipe (one-time, ~1 min). If it fails, the app uses MediaPipe in the browser.
PY=python3
if [ -x .venv/bin/python ]; then
  PY=.venv/bin/python
elif [ ! -f .venv-failed ]; then
  echo "  First run: setting up the Python engine (mediapipe)…"
  for cand in python3.12 python3.11 python3.10 python3; do
    if command -v $cand >/dev/null 2>&1; then
      $cand -m venv .venv && .venv/bin/pip install -q --upgrade pip && .venv/bin/pip install -q mediapipe && PY=.venv/bin/python && break
      rm -rf .venv
    fi
  done
  [ "$PY" = "python3" ] && touch .venv-failed && echo "  (mediapipe install failed; using the browser engine. Delete .venv-failed to retry.)"
fi
command -v ffmpeg >/dev/null 2>&1 || echo "  Tip: brew install ffmpeg to turn on the Python + FFmpeg engine."

( sleep 1.5; open "http://localhost:$PORT" ) &
exec $PY server.py $PORT
