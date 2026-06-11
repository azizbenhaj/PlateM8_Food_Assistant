"""
Tool 2 — pantry_match
Input : list of ingredients the user has
Output: top 10 recipes ranked by pantry overlap + missing ingredients per recipe
"""

import json
from pathlib import Path

import chromadb
from chromadb.utils.embedding_functions import SentenceTransformerEmbeddingFunction

# ── Chroma setup ──────────────────────────────────────────────────────────────
_client = chromadb.PersistentClient(path=str(Path(__file__).parents[2] / "data/chroma"))
_embed  = SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
_col    = _client.get_collection("recipes", embedding_function=_embed)

JSONL = Path(__file__).parents[2] / "data/processed/recipes.jsonl"

# Cache recipe steps/ingredients (loaded once on first use)
_recipe_cache: dict[str, dict] = {}

def _load_cache():
    if _recipe_cache:
        return
    with open(JSONL) as f:
        for line in f:
            r = json.loads(line)
            _recipe_cache[r["recipe_id"]] = r


def _normalize(ingredient: str) -> str:
    """Simple normalization: lowercase, strip."""
    return ingredient.lower().strip()


def _overlap_score(pantry: set[str], recipe_ingredients: list[str]) -> tuple[float, list[str]]:
    """
    Returns (overlap_ratio, missing_ingredients).
    overlap_ratio = how many recipe ingredients you already have (0–1).
    """
    recipe_set = {_normalize(i) for i in recipe_ingredients}
    have   = pantry & recipe_set
    missing = sorted(recipe_set - pantry)
    ratio  = len(have) / len(recipe_set) if recipe_set else 0
    return ratio, missing


# ── Main function ─────────────────────────────────────────────────────────────
def pantry_match(ingredients: list[str], n_results: int = 10) -> dict:
    """
    Args:
        ingredients: ["eggs", "spinach", "feta", "olive oil"]
        n_results  : how many recipes to return (default 10)
    Returns:
        {"matches": [{recipe_id, title, overlap_pct, missing, calories, minutes}, ...]}
    """
    if not ingredients:
        return {"error": "No ingredients provided."}

    pantry = {_normalize(i) for i in ingredients}
    query  = " ".join(ingredients)

    # Step 1: broad semantic search — fetch more candidates then re-rank
    results = _col.query(
        query_texts=[query],
        n_results=min(200, _col.count()),
        include=["metadatas"],
    )

    candidates = list(zip(results["ids"][0], results["metadatas"][0]))

    # Step 2: load full records for ingredient lists
    _load_cache()

    # Step 3: score by pantry overlap
    scored = []
    for rid, meta in candidates:
        recipe = _recipe_cache.get(rid)
        if not recipe:
            continue
        ratio, missing = _overlap_score(pantry, recipe["ingredients"])
        scored.append({
            "recipe_id":   rid,
            "title":       meta["title"],
            "overlap_pct": round(ratio * 100, 1),
            "missing":     missing,
            "calories":    meta["calories"],
            "protein_g":   meta["protein_g"],
            "fat_g":       meta["fat_g"],
            "carbs_g":     meta["carbs_g"],
            "minutes":     meta["minutes"],
        })

    # Sort: most overlap first, then by fewest missing
    scored.sort(key=lambda x: (-x["overlap_pct"], len(x["missing"])))
    top = scored[:n_results]

    return {"pantry": sorted(pantry), "matches": top}


def get_recipe_detail(recipe_id: str) -> dict:
    """
    Returns full recipe: ingredients, steps, time, macros.
    Called in Phase 2 after user picks one from the top-10.
    """
    _load_cache()
    recipe = _recipe_cache.get(recipe_id)
    if not recipe:
        return {"error": f"Recipe {recipe_id} not found."}
    return {
        "recipe_id":  recipe["recipe_id"],
        "title":      recipe["title"],
        "minutes":    recipe["minutes"],
        "ingredients": recipe["ingredients"],
        "steps":      recipe["steps"],
        "calories":   recipe["calories"],
        "protein_g":  recipe["protein_g"],
        "fat_g":      recipe["fat_g"],
        "carbs_g":    recipe["carbs_g"],
        "note":       "Macros are per serving.",
    }


# ── Quick test ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    pantry = ["eggs", "spinach", "feta", "olive oil", "garlic"]
    print(f"Pantry: {pantry}\n")

    result = pantry_match(pantry)
    for i, r in enumerate(result["matches"], 1):
        print(f"{i:2}. {r['title']}")
        print(f"    overlap {r['overlap_pct']}%  |  missing: {r['missing'][:3]}")
        print(f"    {r['calories']} kcal  {r['minutes']} min")
        print()

    # Detail for top pick
    top_id = result["matches"][0]["recipe_id"]
    print("\n── Full recipe detail ──")
    detail = get_recipe_detail(top_id)
    print(f"Title: {detail['title']}")
    print(f"Time:  {detail['minutes']} min")
    print(f"Ingredients: {detail['ingredients']}")
    print(f"Steps: {detail['steps'][:2]}")
