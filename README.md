# Ustaad उस्ताद: an AI personal trainer that grades every rep

Upload a workout video or train live on camera. Ustaad tracks 33 body joints with MediaPipe, counts your reps, scores each one out of 100, and shows **your own skeleton moved into the correct position**, with the exact second to fix.

## Features

- **Upload any workout clip:** you can drag and drop it. The exercise is detected automatically.
- **Live camera:** a real-time rep counter with spoken form cues. The session is recorded, so you can replay it graded.
- **18 exercises graded:** squat, goblet squat, Bulgarian split squat, lunge, deadlift, Romanian deadlift, good morning, kettlebell swing, glute bridge, push-up, shoulder press, push press, dip, bent-over row, pull-up, bicep curl, overhead tricep extension and crunch.
- **Grading overlay:** a colour-coded skeleton, bar path, a ghost of your best rep, a live metrics panel, a chart of the joint angle with a grade stamp for every rep, and a timeline you can click.
- **🎓 Form Fix:** a slow guided replay that freezes on each mistake and draws the corrected pose with arrows showing where to move.
- **📚 Perfect form library:** 31 animated exercises with live angle arcs, target ranges and narration that stays in sync with the movement.
- **AI coach report:** Claude turns the rep numbers into a headline, strengths and timestamped fixes. There's also a printable 2-page technique analysis.
- **Speed:** bar or hip speed in m/s and the speed drop across the set, scaled from your height.
- **Easter eggs:** a namaste greeting, Desi Hinglish mode (Konami code), a victory pose, gold sets and a chai break.

## Run it (Mac)

Double-click **`start.command`**. It opens http://localhost:8092.

Or in a terminal:

```bash
python3 server.py 8092
```

Then open http://localhost:8092 in Chrome. Use a local server rather than opening `index.html` directly, because the camera and modules need a real address.

### Optional: Python engine (FFmpeg + MediaPipe)

```bash
brew install ffmpeg
python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
.venv/bin/python server.py 8092
```

Without it, the same MediaPipe model runs in the browser.

### Optional: Claude coach

Put your Anthropic API key in a file named `.anthropic-key` in this folder, or set `ANTHROPIC_API_KEY`. The file is git-ignored. Without a key, a built-in rule-based coach writes the report instead.

## How it works

1. **Frames:** FFmpeg (`analyze.py`), or the browser playing the video at 4× speed, samples 10–15 frames per second.
2. **Pose:** MediaPipe Pose Landmarker finds 33 joints per frame.
3. **Clean-up:** short dropouts are filled in and the joints are smoothed over time. The side facing the camera is measured for the whole clip, and rep thresholds are learned from your own range of motion.
4. **Reps and grades:** `engine.js` runs a state machine on the main joint angle, then applies form rules for each exercise (depth, torso lean, knees caving in, hip sag, elbow drift, lockout, tempo).
5. **Coach:** only the rep numbers go to Claude (`/api/grade`), never the video.
6. **Overlay and Form Fix:** `app.js` and `perfect.js` draw everything on a canvas.

## Files

| File | What it does |
|---|---|
| `index.html`, `style.css` | The page |
| `app.js` | Upload, live camera, replay overlay, Form Fix, report, library |
| `engine.js` | Joint angles, rep counting, grading rules, exercise detection, corrected poses |
| `perfect.js` | Perfect-form animations (31 exercises) |
| `server.py` | Local server with `/api/health`, `/api/analyze` and `/api/grade` |
| `analyze.py` | Python pipeline: FFmpeg frames, then MediaPipe Pose |
| `start.command` | Double-click launcher for Mac |

Your video never leaves your computer. Ustaad is not medical advice: stop if anything hurts.
