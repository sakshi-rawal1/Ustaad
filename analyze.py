#!/usr/bin/env python3
"""Ustaad video pipeline: FFmpeg slices the video into frames, MediaPipe Pose finds 33 joints in each.

    python3 analyze.py workout.mp4 [--fps 15] > frames.json

Output (same shape the browser engine produces, graded by engine.js):
    {"fps": 15, "width": 1280, "height": 720, "frames": [{"t": 0.0, "lm": [[x, y, z, visibility], ...33] | null}, ...]}
"""
import argparse, json, os, shutil, subprocess, sys, tempfile, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
MODEL_URL = "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/1/pose_landmarker_full.task"
MODEL = HERE / "models" / "pose_landmarker_full.task"


def ensure_model():
    if not MODEL.exists():
        MODEL.parent.mkdir(exist_ok=True)
        print("downloading pose model…", file=sys.stderr)
        urllib.request.urlretrieve(MODEL_URL, MODEL)
    return str(MODEL)


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height",
                          "-of", "json", path], capture_output=True, text=True, check=True).stdout
    s = json.loads(out)["streams"][0]
    return int(s["width"]), int(s["height"])


def slice_frames(path, fps, outdir):
    # 1. FFmpeg: video → JPEG frames at a fixed rate (also applies phone rotation metadata)
    subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vf", f"fps={fps},scale='min(960,iw)':-2", "-q:v", "3",
                    os.path.join(outdir, "f_%05d.jpg")], check=True)
    return sorted(Path(outdir).glob("f_*.jpg"))


def detect(frames, fps):
    # 2. MediaPipe Pose Landmarker on every frame
    import mediapipe as mp
    from mediapipe.tasks import python as mpt
    from mediapipe.tasks.python import vision
    opts = vision.PoseLandmarkerOptions(base_options=mpt.BaseOptions(model_asset_path=ensure_model()),
                                        running_mode=vision.RunningMode.VIDEO, num_poses=1)
    out = []
    with vision.PoseLandmarker.create_from_options(opts) as lmk:
        for i, f in enumerate(frames):
            t = i / fps
            res = lmk.detect_for_video(mp.Image.create_from_file(str(f)), int(t * 1000))
            lm = None
            if res.pose_landmarks:
                lm = [[round(p.x, 4), round(p.y, 4), round(p.z, 4), round(p.visibility or 0, 3)] for p in res.pose_landmarks[0]]
            out.append({"t": round(t, 3), "lm": lm})
    return out


def analyze(path, fps=15):
    tmp = tempfile.mkdtemp(prefix="ustaad_")
    try:
        frames = slice_frames(path, fps, tmp)
        if not frames:
            raise RuntimeError("FFmpeg produced no frames")
        from PIL import Image  # noqa: F401  (pulled in by mediapipe; only used for size)
        with Image.open(frames[0]) as im:
            w, h = im.size
        return {"fps": fps, "width": w, "height": h, "frames": detect(frames, fps)}
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def available():
    """(ok, reason) for whether this machine can run the Python engine."""
    if not shutil.which("ffmpeg"):
        return False, "ffmpeg not found (brew install ffmpeg)"
    try:
        import mediapipe  # noqa: F401
        from mediapipe.tasks.python import vision  # noqa: F401
    except Exception as e:  # noqa: BLE001
        return False, f"mediapipe not installed ({e.__class__.__name__}); pip install mediapipe"
    return True, "ok"


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--fps", type=int, default=15)
    a = ap.parse_args()
    json.dump(analyze(a.video, a.fps), sys.stdout)
