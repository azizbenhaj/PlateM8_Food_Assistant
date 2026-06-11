"""
Step 2 — ETL
Reads RAW_recipes.csv, cleans it, saves data/processed/recipes.jsonl

Nutrition column order: [calories, fat_%dv, sugar_%dv, sodium_%dv, protein_%dv, sat_fat_%dv, carbs_%dv]
%DV reference: protein=50g, fat=78g, carbs=275g (FDA 2000 kcal diet)
We store per-serving macros (serving size unknown, noted in output).
"""

import ast
import json
import pandas as pd
from pathlib import Path

RAW = Path("data/raw/RAW_recipes.csv")
OUT = Path("data/processed/recipes.jsonl")
MAX_ROWS = None     # None = all rows

# %DV reference daily amounts (grams)
DV = {"protein": 50, "fat": 78, "carbs": 275}


def parse_list(value: str) -> list:
    """'['egg', 'milk']' → ['egg', 'milk']"""
    try:
        return ast.literal_eval(value)
    except Exception:
        return []


def parse_nutrition(value: str) -> dict:
    """[51.5, 0.0, 13.0, 0.0, 2.0, 0.0, 4.0] → {calories, protein_g, fat_g, carbs_g}"""
    try:
        n = ast.literal_eval(value)
        return {
            "calories":  round(n[0], 1),
            "fat_g":     round(n[1] / 100 * DV["fat"],     1),
            "protein_g": round(n[4] / 100 * DV["protein"], 1),
            "carbs_g":   round(n[6] / 100 * DV["carbs"],   1),
        }
    except Exception:
        return {"calories": 0, "fat_g": 0, "protein_g": 0, "carbs_g": 0}


def build_search_text(name, ingredients, tags) -> str:
    """Text that gets embedded into Chroma — combines key fields."""
    tag_str = " ".join(tags[:8]) if tags else ""
    ing_str = ", ".join(ingredients[:15]) if ingredients else ""
    return f"{name}. Tags: {tag_str}. Ingredients: {ing_str}."


def run():
    print(f"Loading {RAW} ...")
    df = pd.read_csv(RAW, nrows=MAX_ROWS)  # nrows=None reads all rows
    print(f"  Loaded {len(df)} rows")

    # ── Filter ──────────────────────────────────────────────────────────────
    df = df.dropna(subset=["name", "ingredients", "steps", "nutrition"])
    df = df[df["minutes"].between(1, 300)]          # skip unreasonable times
    df = df[df["n_steps"].between(1, 30)]           # skip too short / too long
    df = df[df["n_ingredients"].between(2, 25)]
    print(f"  After filters: {len(df)} rows")

    # ── Write JSONL ──────────────────────────────────────────────────────────
    OUT.parent.mkdir(parents=True, exist_ok=True)
    written = 0

    with open(OUT, "w") as f:
        for _, row in df.iterrows():
            ingredients = parse_list(row["ingredients"])
            steps       = parse_list(row["steps"])
            tags        = parse_list(row["tags"]) if pd.notna(row.get("tags", "")) else []
            nutrition   = parse_nutrition(row["nutrition"])

            record = {
                "recipe_id":   str(row["id"]),
                "title":       row["name"].strip().title(),
                "minutes":     int(row["minutes"]),
                "ingredients": ingredients,
                "steps":       steps,
                "tags":        tags[:10],
                "search_text": build_search_text(row["name"], ingredients, tags),
                **nutrition,   # calories, fat_g, protein_g, carbs_g
            }

            f.write(json.dumps(record) + "\n")
            written += 1

    print(f"  Written: {written} recipes → {OUT}")
    print()

    # ── Quick spot-check ─────────────────────────────────────────────────────
    with open(OUT) as f:
        sample = json.loads(f.readline())

    print("Sample record:")
    print(f"  title:       {sample['title']}")
    print(f"  minutes:     {sample['minutes']}")
    print(f"  ingredients: {sample['ingredients'][:4]}")
    print(f"  calories:    {sample['calories']}")
    print(f"  protein_g:   {sample['protein_g']}")
    print(f"  fat_g:       {sample['fat_g']}")
    print(f"  carbs_g:     {sample['carbs_g']}")
    print(f"  steps[0]:    {sample['steps'][0][:60]}")
    print(f"  search_text: {sample['search_text'][:80]}")
    print("\nETL done.")


if __name__ == "__main__":
    run()
