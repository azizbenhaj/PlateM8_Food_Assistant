"""
Minimal HTTP server — no FastAPI, no Flask, stdlib only.
Handles:
  POST /api/chat              → ReAct agent
  POST /api/analyze-image     → GPT-4o vision + USDA nutrition chain
  POST /api/notify-meal       → email notification after meal log
  GET  /api/recipe/<id>       → full recipe detail (ingredients, steps, macros)
  GET  /api/lookup?q=<name>   → per-100g USDA macros for one food
Run: python3.11 server.py
"""

import json
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).parent / ".env")
sys.path.insert(0, str(Path(__file__).parent))

from app.agent.react_agent import run
from app.tools.pantry_match import get_recipe_detail
from app.tools.meal_vision import analyze_meal
from app.tools.meal_lookup import _usda_lookup
from app.tools.email_notifier import send_meal_notification


class Handler(BaseHTTPRequestHandler):

    def log_message(self, format, *args):
        print(f"  {self.address_string()} {format % args}")

    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _json(self, data: dict, status: int = 200):
        body = json.dumps(data).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", len(body))
        self._cors()
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_GET(self):
        # ── GET /api/recipe/<id> ──────────────────────────────────────────
        if self.path.startswith("/api/recipe/"):
            recipe_id = self.path.removeprefix("/api/recipe/").strip("/")
            print(f"\n→ GET recipe {recipe_id}")
            self._json(get_recipe_detail(recipe_id))

        # ── GET /api/lookup?q=<name> — per-100g macros for one food ──────
        elif self.path.startswith("/api/lookup"):
            from urllib.parse import urlparse, parse_qs
            qs    = parse_qs(urlparse(self.path).query)
            query = (qs.get("q") or [""])[0].strip()
            if not query:
                self._json({"error": "q parameter required"}, 400)
                return
            print(f"\n→ GET lookup  q={query!r}")
            result = _usda_lookup(query)
            if result:
                self._json(result)
            else:
                self._json({"error": f"No USDA match for '{query}'"}, 404)

        else:
            self._json({"error": "not found"}, 404)

    def do_POST(self):
        try:
            length = int(self.headers.get("Content-Length", 0))
            body   = json.loads(self.rfile.read(length))
        except Exception as exc:
            self._json({"error": f"Bad request: {exc}"}, 400)
            return

        # ── POST /api/chat ────────────────────────────────────────────────
        if self.path == "/api/chat":
            try:
                message = body.get("message", "")
                profile = body.get("profile", {})

                print(f"\n→ chat: {message[:80]}")
                result = run(message, profile)
                print(f"← tool={result['tool_used']}")

                self._json({
                    "reply":     result["output"],
                    "tool_used": result["tool_used"],
                    "data":      result.get("data"),
                })
            except Exception as exc:
                print(f"[ERROR] /api/chat  {exc}")
                try:
                    self._json({"error": str(exc), "reply": "Sorry, an error occurred.", "tool_used": "none", "data": None}, 500)
                except Exception:
                    pass

        # ── POST /api/analyze-image ───────────────────────────────────────
        elif self.path == "/api/analyze-image":
            try:
                image_b64 = body.get("image_b64", "")
                profile   = body.get("profile", {})

                if not image_b64:
                    self._json({"error": "image_b64 is required"}, 400)
                    return

                print(f"\n→ analyze-image  b64_len={len(image_b64)}")
                result = analyze_meal(image_b64, profile)
                print(f"← items={len(result.get('items', []))}  totals={result.get('totals')}")
                self._json(result)

            except Exception as exc:
                print(f"[ERROR] /api/analyze-image  {exc}")
                try:
                    self._json({"error": str(exc), "items": [], "totals": {}, "notes": ""}, 500)
                except Exception:
                    pass

        # ── POST /api/notify-meal ─────────────────────────────────────────
        elif self.path == "/api/notify-meal":
            try:
                profile  = body.get("profile", {})
                meal     = body.get("meal", {})
                meal_id  = meal.get("id", "")

                if not profile or not meal:
                    self._json({"error": "profile and meal are required"}, 400)
                    return

                print(f"\n→ notify-meal  meal={meal.get('name','?')!r}  to={__import__('os').getenv('NOTIFY_TO','(NOTIFY_TO not set)')}")
                result = send_meal_notification(profile, meal, meal_id)
                self._json(result)

            except Exception as exc:
                print(f"[ERROR] /api/notify-meal  {exc}")
                try:
                    self._json({"ok": False, "error": str(exc)}, 500)
                except Exception:
                    pass

        else:
            self._json({"error": "not found"}, 404)


if __name__ == "__main__":
    port = 8000
    print(f"Food Assistant backend on http://localhost:{port}")
    print("Press Ctrl+C to stop.\n")
    HTTPServer(("localhost", port), Handler).serve_forever()
