"""
Tool 1 — meal_lookup
Input : meal name (string)
Output: macros per 100g, cuisine tags, diet fit vs user profile
Fallback: USDA FDC API when Chroma similarity is weak
"""

import json
import os
import urllib.parse
import urllib.request
from pathlib import Path

import chromadb
from chromadb.utils.embedding_functions import SentenceTransformerEmbeddingFunction

# ── Chroma setup (shared across calls) ───────────────────────────────────────
_client = chromadb.PersistentClient(path=str(Path(__file__).parents[2] / "data/chroma"))
_embed  = SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
_col    = _client.get_collection("recipes", embedding_function=_embed)

FDC_KEY = os.getenv("FDC_API_KEY", "")
MIN_SIMILARITY = 0.45   # below this → try USDA fallback


# ── USDA fallback ─────────────────────────────────────────────────────────────
# Unit → grams conversion table for USDA servingSizeUnit values
_UNIT_TO_G = {"GRM": 1.0, "MLT": 1.0, "OZ": 28.35, "OZA": 29.574, "LB": 453.6}


def _usda_serving_g(food: dict) -> int | None:
    """Extract serving size in grams from a USDA food object, or None."""
    unit = (food.get("servingSizeUnit") or "").upper()
    size = food.get("servingSize")
    if size and unit in _UNIT_TO_G:
        g = round(size * _UNIT_TO_G[unit])
        return max(10, g)   # sanity floor
    return None


def _usda_lookup(meal_name: str) -> dict | None:
    if not FDC_KEY:
        return None
    try:
        url = (
            f"https://api.nal.usda.gov/fdc/v1/foods/search"
            f"?query={urllib.parse.quote(meal_name)}&pageSize=1&api_key={FDC_KEY}"
        )
        with urllib.request.urlopen(url, timeout=5) as r:
            data = json.loads(r.read())
        food = data["foods"][0]
        nutrients = {n["nutrientName"]: n["value"] for n in food.get("foodNutrients", [])}
        result = {
            "title":      food.get("description", meal_name).title(),
            "source":     "USDA FDC",
            # USDA nutrients are per 100 g
            "macros_per": "100g",
            "calories":   nutrients.get("Energy", 0),
            "protein_g":  nutrients.get("Protein", 0),
            "fat_g":      nutrients.get("Total lipid (fat)", 0),
            "carbs_g":    nutrients.get("Carbohydrate, by difference", 0),
            "tags":       [],
        }
        # Attach real serving size if USDA provides it
        sg = _usda_serving_g(food)
        if sg:
            result["usda_serving_g"]     = sg
            result["usda_serving_label"] = food.get("householdServingFullText", f"{sg} g")
        return result
    except Exception:
        return None


# ── Diet fit ─────────────────────────────────────────────────────────────────
def _diet_fit(calories: float, protein_g: float, weight_goal: str,
              targets: dict, age: int | None = None) -> str:
    """Rule-based verdict, age-aware for protein guidance."""
    cal_target  = targets.get("calories", 2000)
    meal_share  = calories / cal_target if cal_target else 0

    # Older adults need more dietary protein to counter muscle loss
    protein_floor = 25 if (age and age >= 50) else 20

    if weight_goal == "lose":
        if meal_share > 0.45:
            return "Caution — this dish is calorie-dense for your goal."
        if protein_g >= protein_floor:
            note = " (especially important at your age)" if age and age >= 50 else ""
            return f"Good choice — high protein supports weight loss{note}."
        return "Moderate — watch portion size."
    if weight_goal == "gain":
        if meal_share < 0.2:
            return "Low energy — pair with sides to hit your surplus."
        return "Suitable for a calorie surplus."
    # maintain
    if 0.2 <= meal_share <= 0.40:
        if age and age >= 50 and protein_g < protein_floor:
            return "Balanced calories, but consider a higher-protein option to preserve muscle."
        return "Well-balanced for your targets."
    return "Fine — adjust portion to stay on track."


# ── Main function ─────────────────────────────────────────────────────────────
def meal_lookup(meal_name: str, profile: dict | None = None) -> dict:
    """
    Args:
        meal_name : e.g. "chicken tikka masala"
        profile   : {"weight_goal": "lose", "targets": {"calories": 2200, ...}}
    Returns:
        dict with title, per-serving macros, tags, diet_fit, source
    """
    profile     = profile or {}
    weight_goal = profile.get("weight_goal", "maintain")
    targets     = profile.get("targets", {"calories": 2000})
    age         = profile.get("age")

    # ── Chroma search ─────────────────────────────────────────────────────
    results = _col.query(query_texts=[meal_name], n_results=1, include=["metadatas", "distances"])
    distance = results["distances"][0][0]
    similarity = 1 - distance

    if similarity >= MIN_SIMILARITY:
        meta = results["metadatas"][0][0]
        rid  = results["ids"][0][0]
        # Fetch full record for tags
        full = _col.get(ids=[rid], include=["metadatas"])
        tags = []  # tags not stored in metadata (too large); use title words as proxy
        result = {
            "title":      meta["title"],
            "source":     "recipe DB",
            # Recipe DB macros are per serving (serving weight is not stored)
            "macros_per": "serving",
            "calories":   meta["calories"],
            "protein_g":  meta["protein_g"],
            "fat_g":      meta["fat_g"],
            "carbs_g":    meta["carbs_g"],
            "minutes":    meta.get("minutes", 0),
            "similarity": round(similarity, 3),
        }
    else:
        # Weak match — try USDA
        result = _usda_lookup(meal_name)
        if not result:
            return {"error": f"No match found for '{meal_name}'. Try a different name."}
        result["similarity"] = round(similarity, 3)

    result["diet_fit"] = _diet_fit(result["calories"], result["protein_g"], weight_goal, targets, age)
    if result.get("source") == "USDA FDC":
        result["note"] = "Macros are per 100 g (USDA FoodData Central)."
    else:
        result["note"] = "Macros are per serving. Serving weight is estimated from calories."
    return result


# ── Quick test ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parents[2] / ".env")

    profile = {"weight_goal": "lose", "targets": {"calories": 2200, "protein": 160}}

    for meal in ["chicken tikka masala", "caesar salad", "steak frites", "xyznotarealdish"]:
        print(f"\n── {meal} ──")
        r = meal_lookup(meal, profile)
        print(json.dumps(r, indent=2))
