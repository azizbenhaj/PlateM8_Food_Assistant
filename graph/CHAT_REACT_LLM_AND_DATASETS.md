# Chat ReAct pipeline — LLM API & dataset selection

**Scope:** Pipeline from [`chat-react-pipeline.mermaid`](./chat-react-pipeline.mermaid) only (ingredients + meal tools, ReAct, log to profile).  
**Sources:** three SN Lab PDFs (`PDF_COMPARISON_RESUME.md`), [`drafts/memory/tech_stack.md`](../../drafts/memory/tech_stack.md), web research (Food.com, USDA FDC, HF).

---

## 1. Decision summary (what to use)

| Layer | **Selected** | Role |
|-------|----------------|------|
| **ReAct LLM** | **OpenAI `gpt-4o-mini`** | Tool choice, Phase 1 & 2 dialogue, diet wording |
| **ReAct LLM (lab / IBM)** | **watsonx `ibm/granite-3-3-8b-instruct`** | Optional; same prompts as PDF 1 Granite RAG |
| **Embeddings** | **`sentence-transformers/all-MiniLM-L6-v2`** | Chroma vectors — **not** an LLM (PDF 1) |
| **Vector DB** | **ChromaDB** (persistent) | `pantry_match`, `meal_lookup` search |
| **Core recipe index** | **FoodDataSet.json** + **Food.com `RAW_recipes`** (subset) | See §4 |
| **Nutrition authority** | **USDA FoodData Central API** | Per 100 g when dish missing or validation |
| **User state** | **`users.json`** (your app) | Targets, `weightGoal`, `consumed` — not a public dataset |

---

## 2. LLM API — detailed choice

### 2.1 Recommended primary: **OpenAI `gpt-4o-mini`**

| Requirement (your pipeline) | Fit |
|-----------------------------|-----|
| ReAct: pick `meal_lookup` vs `pantry_match` | Reliable **function / tool calling** |
| Phase 2: full recipe narrative + diet feedback | Strong instruction following |
| Structured fields (ingredients, steps, macros) | **JSON schema / structured outputs** |
| Cost at 3 iterations × 2 phases | Low $ vs `gpt-4o` |
| LangChain / LangGraph ecosystem | First-class integrations |

**Suggested settings**

- Phase 1 (tool routing): `temperature` 0.1–0.2, `max_tokens` ~800  
- Phase 2 (recipe card): `temperature` 0.3–0.5  
- Force tool calls when intent is ambiguous (system prompt: “must call a tool before claiming recipe data”)

**Env:** `OPENAI_API_KEY` in backend only (never in React).

### 2.2 Lab alignment: **IBM watsonx.ai** (PDF 1 + 3)

Use when you deploy on **Skills Network** or want parity with course materials.

| PDF | Model in lab | Use in *this* pipeline |
|-----|----------------|-------------------------|
| **PDF 1** | `ibm/granite-8b-code-instruct` via `ModelInference` | **Upgrade to** `ibm/granite-3-3-8b-instruct` (better chat than code-instruct) |
| **PDF 2** | `meta-llama/llama-4-maverick-17b-128e-instruct-fp8` (vision) | **Do not use** for chat — reserve for **meal photo** pipeline |
| **PDF 3** | Granite 3.1 + Llama 3.2 Vision | Text agents only; vision separate |

**SDK:** `ibm-watsonx-ai` ≥ 1.3.24 (PDF 1 pin); `project_id`: Skills Network value from lab.  
**Pattern:** Same as `enhanced_rag_chatbot.py` — `prepare_context_for_llm` + generate; wrap as ReAct via LangChain watsonx chat model.

### 2.3 When to step up to **`gpt-4o`**

- Tool routing errors after tuning prompts  
- Weak “missing ingredient” explanations  
- Comparison mode (PDF 1) added later  

### 2.4 What **not** to use for this pipeline

| API | Reason |
|-----|--------|
| Llama 4 Maverick / Llama 3.2 Vision | Multimodal — PDF 2/3 **photo** path only |
| Embedding APIs (OpenAI ada) for catalog | PDF 1 standardizes **local MiniLM** + Chroma; avoids duplicate cost |
| Granite 8b **code** instruct as primary | Optimized for code, not recipe chat |

### 2.5 Provider switch (implementation note)

```text
LLM_PROVIDER=openai   # default: gpt-4o-mini
LLM_PROVIDER=watsonx  # granite-3-3-8b-instruct
```

One interface; same tool schemas (Pydantic). ReAct loop unchanged.

---

## 3. How each PDF maps to Chat ReAct

| PDF | Lab focus | What we **take** for Chat ReAct |
|-----|-----------|--------------------------------|
| **SN Lab Editor.pdf** | Chroma + MiniLM + `FoodDataSet.json` + filtered search + Granite RAG | **Entire retrieval stack**; metadata filters (`cuisine_type`, `calories`); RAG context assembly; comparison mode later |
| **SN Lab Editor-.pdf** | Flask + vision + Maverick | **Nothing** for chat LLM; later link logged meal **photo** to same storage as profile |
| **SN Lab Editor--.pdf** | CrewAI + Pydantic + dietary tools | **Pydantic** output models; **diet filter** logic inspiration for “fits your weightGoal”; not their image crews |

---

## 4. Datasets — what to download and why

### 4.1 Tier 1 — Required (build both tools)

#### A) **`FoodDataSet.json`** (PDF 1 — mandatory)

| | |
|--|--|
| **Source** | IBM Skills Network lab — Part 1 Task 1.B `wget` (exact URL in **`SN Lab Editor.pdf`**) |
| **Also noted in** | `drafts/implementation/implementation_log.md` |
| **Format** | JSON array of food objects |
| **Key fields** (from lab / `tech_stack.md`) | `food_id`, `food_name`, `food_description`, `food_calories_per_serving`, `food_nutritional_factors`, `food_ingredients`, `food_health_benefits`, `cooking_method`, `cuisine_type`, `food_features` |
| **Tool** | **`meal_lookup`** (primary); also boosts **`pantry_match`** for named dishes |
| **Chroma metadata** | `calories`, `cuisine_type`, `ingredients` (parsed list), `source=food_dataset` |

**Why:** Exact match to PDF 1 `load_food_data` → `populate_similarity_collection` → `perform_filtered_similarity_search`. Fastest path to working demo.

**Gap vs your UI:** Lab has calories **per serving**, not always per 100 g — normalize at ingest:  
`calories_per_100g = calories_per_serving / serving_grams` (estimate 250 g serving if missing).

---

#### B) **Food.com — `RAW_recipes.csv`** (mandatory for ingredients path)

| | |
|--|--|
| **Source** | [Kaggle — Food.com Recipes and User Interactions](https://www.kaggle.com/datasets/shuyangli94/food-com-recipes-and-user-interactions) |
| **Size** | ~231k recipes; **use subset 50k–80k** for dev (filter: has steps, has nutrition, `n_ingredients` ≤ 20) |
| **Columns you need** | `name`, `id`, `ingredients`, `steps`, `minutes`, `nutrition` (calories, protein, carbs, fat as %DV or parsed), `tags` |
| **Tool** | **`pantry_match`** (top 10 by ingredient overlap + embedding); **`recipe_detail`** (by `recipe_id`) |
| **Chroma document text** | Title + ingredients + tags + first step snippet |
| **Missing ingredients** | `pantry_set` vs `recipe_ingredients` set difference (Python, not LLM) |

**Why:** PDF 1 dataset is food **items**, not full **recipes with steps**. Food.com fills: steps, time, full ingredient list, ten-recipe pantry flow.

**Nutrition note:** `nutrition` column is often `% Daily Value` — convert using standard 2000 kcal / 50 g protein baselines or cross-check with USDA (Tier 2).

---

### 4.2 Tier 2 — Strongly recommended (per 100 g + meal_lookup fallback)

#### C) **USDA FoodData Central (FDC)**

| | |
|--|--|
| **Source** | [fdc.nal.usda.gov](https://fdc.nal.usda.gov/) — [API guide](https://fdc.nal.usda.gov/api-guide) + Foundation Foods JSON download |
| **API** | `GET /fdc/v1/foods/search` (free key) |
| **Tool** | **`meal_lookup`** when Chroma score &lt; threshold (e.g. similarity &lt; 0.75); enrich per 100 g macros |
| **Python** | `usda-fdc` client optional for batch recipe analysis |

**Why:** PDF 2/3 assume credible **calorie / macro** numbers; FDC is the standard reference for “steak with pommes frites” style queries when no recipe row exists.

---

### 4.3 Tier 3 — Optional accelerators

| Dataset | Source | When |
|---------|--------|------|
| **recipes-with-nutrition** | [HF — datahiveai/recipes-with-nutrition](https://huggingface.co/datasets/datahiveai/recipes-with-nutrition) (~39k) | Quick ingest if Kaggle signup delayed; pre-structured nutrients |
| **RecipeNLG** | Academic / GitHub mirrors | Scale beyond Food.com later |
| **Open Food Facts** | openfoodfacts.org | Branded packaged foods — low priority for home cooking chat |

---

## 5. Dataset → tool matrix

| Tool | Primary data | Search method | Fallback |
|------|----------------|---------------|----------|
| **`pantry_match`** | Food.com (+ FoodDataSet dishes) | Chroma semantic + **ingredient overlap score** (rank top 10) | Widen filters; suggest “add X” from common pairs |
| **`recipe_detail`** | Food.com by `recipe_id` | Direct DB lookup (no LLM) | — |
| **`meal_lookup`** | FoodDataSet + Chroma | Semantic match on `food_name` / description | USDA FDC search by dish name |
| **Diet feedback** | — | LLM + rules | Profile `weightGoal`, targets, PDF3-style filters |
| **Log to profile** | `users.json` | App logic | `consumed += portion × per_100g` |

---

## 6. Unified ingest plan (one Chroma, two collections)

```text
data/raw/FoodDataSet.json          → collection: foods_lab
data/raw/food_com_recipes.parquet  → collection: recipes_foodcom
```

| Collection | Embedding | Metadata for filters |
|------------|-----------|----------------------|
| `foods_lab` | MiniLM | `cuisine_type`, `calories`, `protein`, `carbs`, `fat`, `ingredients[]` |
| `recipes_foodcom` | MiniLM | `recipe_id`, `minutes`, `n_ingredients`, `calories`, `tags`, `ingredients[]` |

**PDF 1 parity:** cosine HNSW, same as `create_similarity_search_collection`.

---

## 7. Per 100 g normalization (your UI contract)

All tools should return macros **per 100 g** (plus optional per serving):

| Source | Normalization |
|--------|----------------|
| FoodDataSet | `food_calories_per_serving` + assumed or stated serving weight |
| Food.com | Parse `nutrition` list → kcal and macros → per 100 g using recipe yield estimate |
| USDA FDC | Already per 100 g for many foundation foods |

Logging to profile:  
`eaten_kcal = (grams_eaten / 100) * kcal_per_100g` (same for protein, carbs, fat).

---

## 8. Download checklist

```bash
# 1) PDF 1 — copy URL from SN Lab Editor.pdf Part 1.B
wget -O data/raw/FoodDataSet.json '<URL_FROM_PDF>'

# 2) Food.com — manual Kaggle download
#    Place RAW_recipes.csv → data/raw/

# 3) USDA — register API key
#    https://fdc.nal.usda.gov/api-key-signup.html
export FDC_API_KEY=...

# 4) Optional HF
# pip install datasets
# python scripts/download_hf_recipes.py  # your future script
```

---

## 9. Cost & ops (rough)

| Item | Dev cost |
|------|----------|
| `gpt-4o-mini` ReAct (~6 calls/user turn worst case) | Cents per session |
| MiniLM + Chroma local | Free |
| USDA API | Free tier |
| watsonx Skills Network | Included in lab credits |

---

## 10. Final recommendation card

**Ship Chat ReAct with:**

1. **LLM:** `gpt-4o-mini` (watsonx toggle for IBM lab).  
2. **Embeddings:** `all-MiniLM-L6-v2` + **ChromaDB** (PDF 1).  
3. **Data:** **`FoodDataSet.json`** + **Food.com `RAW_recipes` (50k subset)** + **USDA FDC API** fallback.  
4. **Skip for v1:** FAISS, LlamaIndex, CrewAI (add only if compare-mode or multi-agent planning needs it).

**Next implementation step (when you code):** ingest script → two Chroma collections → FastAPI tools → wire React `ChatRecipesPage` to `/api/v1/chat`.

---

*Related:* [`CHAT_REACT_STEP1.md`](./CHAT_REACT_STEP1.md) · [`PDF_COMPARISON_RESUME.md`](../../PDF_COMPARISON_RESUME.md)
