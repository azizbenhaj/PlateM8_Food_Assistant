"""
Meal image analysis pipeline (Step 2 + Step 3).

Step 2 — Vision:
  Sends the image to GPT-4o vision.
  Returns a structured list of detected food items with estimated gram weights
  and GPT-4o's own per-100 g macro estimates as a fallback.

Step 3 — Nutrition chain (Option A, two-step, no agent loop):
  For each detected item, queries USDA FoodData Central for accurate per-100 g macros.
  Falls back to GPT-4o's estimates when USDA has no match.
  Scales every item's macros by (grams / 100).
  Aggregates totals.
"""

import json
import os
import sys
from pathlib import Path

from openai import OpenAI

# Reuse the existing USDA lookup from meal_lookup
sys.path.insert(0, str(Path(__file__).parents[2]))
from app.tools.meal_lookup import _usda_lookup

_client: OpenAI | None = None


def _get_client() -> OpenAI:
    global _client
    if _client is None:
        _client = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
    return _client


# ── System prompt ─────────────────────────────────────────────────────────────
_VISION_SYSTEM = """\
You are a nutrition expert analyzing a meal photo.
Return ONLY valid JSON — no markdown, no explanation.

Schema:
{
  "items": [
    {
      "name": "<food name, specific>",
      "grams": <estimated integer weight in grams>,
      "confidence": "high" | "medium" | "low",
      "per_100g": {
        "calories": <number>,
        "protein_g": <number>,
        "fat_g": <number>,
        "carbs_g": <number>
      }
    }
  ],
  "notes": "<one sentence about the plate or estimation method>"
}

Rules:
- List every distinct food component visible on the plate separately.
- Use the plate / utensils as a size reference for gram estimates.
- per_100g values are YOUR own estimates; they will be overridden by a nutrition DB when possible.
- If the image does not contain food, return {"error": "no food detected", "items": [], "notes": ""}.
"""


# ── Step 2: vision call ───────────────────────────────────────────────────────
def _vision_detect(image_b64: str) -> dict:
    """Send image to GPT-4o, return parsed item list."""
    print("[VISION] Calling GPT-4o vision…")
    resp = _get_client().chat.completions.create(
        model="gpt-4o",
        messages=[{
            "role": "user",
            "content": [
                {"type": "text",      "text": _VISION_SYSTEM},
                {"type": "image_url", "image_url": {
                    "url":    f"data:image/jpeg;base64,{image_b64}",
                    "detail": "high",
                }},
            ],
        }],
        max_tokens=800,
        response_format={"type": "json_object"},
        temperature=0,
    )

    raw = resp.choices[0].message.content or "{}"
    print(f"[VISION] Raw response ({len(raw)} chars): {raw[:200]}")

    try:
        return json.loads(raw)
    except json.JSONDecodeError as e:
        print(f"[VISION] JSON parse error: {e}")
        return {"error": f"Vision model returned invalid JSON: {e}", "items": [], "notes": ""}


# ── Step 3: nutrition chain ───────────────────────────────────────────────────
def _enrich_item(item: dict) -> dict:
    """
    Augment a single detected item with accurate per-100 g macros from USDA.
    Falls back to GPT-4o estimates when USDA has no result.
    Returns the item with scaled macros for the detected gram weight.
    """
    name  = item.get("name", "")
    grams = max(1, int(item.get("grams", 100)))

    # Try USDA first
    usda = _usda_lookup(name)

    if usda and "error" not in usda:
        per100 = {
            "calories":  float(usda.get("calories",  0)),
            "protein_g": float(usda.get("protein_g", 0)),
            "fat_g":     float(usda.get("fat_g",     0)),
            "carbs_g":   float(usda.get("carbs_g",   0)),
        }
        source = "USDA FDC"
        print(f"[NUTRITION] {name!r}  →  USDA: {per100['calories']:.0f} kcal/100g")
    else:
        # Fallback: use GPT-4o's own per-100 g estimate
        gpt_est = item.get("per_100g", {})
        per100 = {
            "calories":  float(gpt_est.get("calories",  0)),
            "protein_g": float(gpt_est.get("protein_g", 0)),
            "fat_g":     float(gpt_est.get("fat_g",     0)),
            "carbs_g":   float(gpt_est.get("carbs_g",   0)),
        }
        source = "GPT-4o estimate"
        print(f"[NUTRITION] {name!r}  →  USDA miss, using GPT-4o estimate")

    # Scale to the detected portion
    ratio = grams / 100.0
    return {
        "name":       name,
        "grams":      grams,
        "confidence": item.get("confidence", "medium"),
        "source":     source,
        "per_100g":   per100,
        # Scaled macros for the actual portion
        "calories":   round(per100["calories"]  * ratio, 1),
        "protein":    round(per100["protein_g"] * ratio, 1),
        "fat":        round(per100["fat_g"]     * ratio, 1),
        "carbs":      round(per100["carbs_g"]   * ratio, 1),
    }


def _aggregate_totals(items: list[dict]) -> dict:
    return {
        "calories": round(sum(i["calories"] for i in items), 1),
        "protein":  round(sum(i["protein"]  for i in items), 1),
        "fat":      round(sum(i["fat"]      for i in items), 1),
        "carbs":    round(sum(i["carbs"]    for i in items), 1),
        "grams":    sum(i["grams"]          for i in items),
    }


# ── Public entry point ────────────────────────────────────────────────────────
def analyze_meal(image_b64: str, profile: dict | None = None) -> dict:
    """
    Full pipeline: vision detection → USDA nutrition lookup → scaled totals.

    Returns:
        {
            "items":  [ { name, grams, confidence, source,
                          calories, protein, fat, carbs, per_100g } ],
            "totals": { calories, protein, fat, carbs, grams },
            "notes":  str,
        }
    or on error:
        { "error": str, "items": [], "totals": {...zeros} }
    """
    profile = profile or {}

    # ── Step 2: detect foods ──────────────────────────────────────────────
    vision = _vision_detect(image_b64)

    if vision.get("error"):
        return {
            "error":  vision["error"],
            "items":  [],
            "totals": {"calories": 0, "protein": 0, "fat": 0, "carbs": 0, "grams": 0},
            "notes":  vision.get("notes", ""),
        }

    raw_items = vision.get("items", [])
    if not raw_items:
        return {
            "error":  "No food items detected in the image.",
            "items":  [],
            "totals": {"calories": 0, "protein": 0, "fat": 0, "carbs": 0, "grams": 0},
            "notes":  vision.get("notes", ""),
        }

    print(f"[VISION] Detected {len(raw_items)} items: {[i.get('name') for i in raw_items]}")

    # ── Step 3: enrich each item with nutrition data ───────────────────────
    enriched = [_enrich_item(item) for item in raw_items]
    totals   = _aggregate_totals(enriched)

    print(f"[PIPELINE] Totals: {totals['calories']} kcal  "
          f"P {totals['protein']}g  C {totals['carbs']}g  F {totals['fat']}g")

    return {
        "items":  enriched,
        "totals": totals,
        "notes":  vision.get("notes", ""),
    }
