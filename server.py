#!/usr/bin/env python3
"""Ustaad local server: static files + /api/health, /api/analyze (Python engine), /api/grade (Claude coach).

ANTHROPIC_API_KEY comes from the environment or a one-line file named .anthropic-key next to this script.
"""
import json, os, re, sys, tempfile, urllib.request
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import analyze as pipeline  # noqa: E402

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8092
MODEL = os.environ.get("USTAAD_MODEL", "claude-haiku-4-5")


def api_key():
    k = os.environ.get("ANTHROPIC_API_KEY", "").strip()
    f = HERE / ".anthropic-key"
    if not k and f.exists():
        k = f.read_text().strip()
    return k


SYSTEM = """You are Ustaad, an expert strength coach reviewing one set of an exercise.
You get per-rep data measured by pose tracking: timestamps (seconds), score out of 100, joint-angle depth, and detected faults with the time they happened.
Reply with ONLY a JSON object, no prose around it:
{"overall": <int 0-100, close to the average rep score>,
 "headline": "<max 8 words, punchy>",
 "summary": "<2-3 sentences: how the set went, any fatigue trend across reps, the single most important fix>",
 "strengths": ["<short>", ...up to 3],
 "fixes": [{"t": <seconds where it is clearest>, "issue": "<what went wrong and on which reps>", "cue": "<one coaching cue, imperative, max 10 words>"}, ...up to 4, most important first]}
Be specific, warm and direct. Only use what the data shows; don't invent problems. If desi is true, sprinkle light Hinglish (e.g. shabaash, chalo) into the headline and summary."""


class H(SimpleHTTPRequestHandler):
    def __init__(self, *a, **k):
        super().__init__(*a, directory=str(HERE), **k)

    def log_message(self, fmt, *args):
        if "/api/" in (args[0] if args else ""):
            sys.stderr.write("  " + fmt % args + "\n")

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def j(self, code, obj):
        b = json.dumps(obj).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path.startswith("/api/health"):
            ok, why = pipeline.available()
            return self.j(200, {"python": ok, "why": why, "llm": bool(api_key()), "model": MODEL})
        if self.path.startswith("/models/") or self.path.startswith("/.anthropic"):
            return self.j(404, {"error": "nope"})
        return super().do_GET()

    def body(self):
        n = int(self.headers.get("Content-Length") or 0)
        return self.rfile.read(n)

    def do_POST(self):
        if self.path.startswith("/api/analyze"):
            return self.analyze()
        if self.path.startswith("/api/grade"):
            return self.grade()
        return self.j(404, {"error": "unknown"})

    def analyze(self):
        ok, why = pipeline.available()
        if not ok:
            return self.j(501, {"error": why})
        m = re.search(r"fps=(\d+)", self.path)
        fps = max(5, min(30, int(m.group(1)) if m else 15))
        data = self.body()
        fd, path = tempfile.mkstemp(prefix="ustaad_", suffix=".video")
        try:
            with os.fdopen(fd, "wb") as f:
                f.write(data)
            sys.stderr.write(f"  analyzing {len(data) / 1e6:.1f} MB at {fps} fps…\n")
            return self.j(200, pipeline.analyze(path, fps))
        except Exception as e:  # noqa: BLE001
            return self.j(500, {"error": str(e)})
        finally:
            os.unlink(path)

    def grade(self):
        key = api_key()
        if not key:
            return self.j(501, {"error": "no ANTHROPIC_API_KEY"})
        try:
            payload = json.loads(self.body() or b"{}")
            req = urllib.request.Request("https://api.anthropic.com/v1/messages", method="POST", headers={
                "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json"},
                data=json.dumps({"model": MODEL, "max_tokens": 900, "system": SYSTEM,
                                 "messages": [{"role": "user", "content": json.dumps(payload)[:20000]}]}).encode())
            with urllib.request.urlopen(req, timeout=40) as r:
                res = json.loads(r.read())
            text = "".join(c.get("text", "") for c in res.get("content", []) if c.get("type") == "text")
            out = json.loads(re.search(r"\{.*\}", text, re.S).group(0))
            out["source"] = f"Claude ({MODEL})"
            return self.j(200, out)
        except Exception as e:  # noqa: BLE001
            return self.j(502, {"error": str(e)})


if __name__ == "__main__":
    ok, why = pipeline.available()
    print(f"\n  Ustaad running at http://localhost:{PORT}")
    print(f"  Python engine (FFmpeg + MediaPipe): {'ON' if ok else 'off — ' + why} ")
    print(f"  Claude coach: {'ON' if api_key() else 'off — put your key in ustaad/.anthropic-key'}\n")
    ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
