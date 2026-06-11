"""
Step 3 — Chroma ingest
Reads data/processed/recipes.jsonl, embeds with MiniLM, stores in ChromaDB.
Run once. Re-running recreates the collection from scratch.
"""

import json
import time
from pathlib import Path

import chromadb
from chromadb.utils.embedding_functions import SentenceTransformerEmbeddingFunction

JSONL   = Path("data/processed/recipes.jsonl")
CHROMA  = Path("data/chroma")
COLLECTION = "recipes"
BATCH   = 512   # records per Chroma add() call

def load_records():
    with open(JSONL) as f:
        return [json.loads(line) for line in f]

def run():
    print("Loading records ...")
    records = load_records()
    print(f"  {len(records)} records loaded")

    print("Connecting to Chroma ...")
    client = chromadb.PersistentClient(path=str(CHROMA))

    # Delete old collection if it exists, start fresh
    try:
        client.delete_collection(COLLECTION)
        print("  Old collection deleted")
    except Exception:
        pass

    embed_fn = SentenceTransformerEmbeddingFunction(model_name="all-MiniLM-L6-v2")
    col = client.create_collection(
        name=COLLECTION,
        embedding_function=embed_fn,
        metadata={"hnsw:space": "cosine"},
    )
    print(f"  Collection '{COLLECTION}' created")

    # ── Batch ingest ─────────────────────────────────────────────────────────
    total   = len(records)
    batches = (total + BATCH - 1) // BATCH
    start   = time.time()

    for i in range(batches):
        chunk = records[i * BATCH : (i + 1) * BATCH]

        col.add(
            ids        = [r["recipe_id"]   for r in chunk],
            documents  = [r["search_text"] for r in chunk],
            metadatas  = [
                {
                    "title":       r["title"],
                    "minutes":     r["minutes"],
                    "calories":    r["calories"],
                    "protein_g":   r["protein_g"],
                    "fat_g":       r["fat_g"],
                    "carbs_g":     r["carbs_g"],
                    "ingredients": ", ".join(r["ingredients"][:15]),
                    "n_steps":     len(r["steps"]),
                }
                for r in chunk
            ],
        )

        done = min((i + 1) * BATCH, total)
        elapsed = time.time() - start
        rate = done / elapsed if elapsed > 0 else 0
        eta  = (total - done) / rate if rate > 0 else 0
        print(f"  {done}/{total}  ({rate:.0f} rec/s  ETA {eta/60:.1f} min)", end="\r")

    print(f"\n\nDone. {total} records ingested in {(time.time()-start)/60:.1f} min")

    # ── Smoke test ───────────────────────────────────────────────────────────
    print("\nSmoke test — query: 'pasta with tomato sauce'")
    results = col.query(query_texts=["pasta with tomato sauce"], n_results=3)
    for title, meta in zip(results["documents"][0], results["metadatas"][0]):
        print(f"  · {meta['title']}  ({meta['calories']} kcal)")

    print("\nSmoke test — query: 'eggs spinach feta'")
    results = col.query(query_texts=["eggs spinach feta"], n_results=3)
    for title, meta in zip(results["documents"][0], results["metadatas"][0]):
        print(f"  · {meta['title']}  ({meta['calories']} kcal)")

if __name__ == "__main__":
    run()
