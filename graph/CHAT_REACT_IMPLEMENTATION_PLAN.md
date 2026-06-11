# Chat ReAct — implementation plan (up to “tool used”)

**Goal:** Reach the point on [`chat-react-pipeline.mermaid`](./chat-react-pipeline.mermaid) where **Phase 1** has run **Think → Act → tool executes → Observe**, and you hit **`ROUTE` / “Tool used?”** with real JSON from `meal_lookup` or `pantry_match`.

**Out of scope for this plan:** showing results in UI, Phase 2, log meal, profile update (`M_OUT` → `END_CHAT` and everything after `ROUTE`).

**Reference docs:** [`CHAT_REACT_STEP1.md`](./CHAT_REACT_STEP1.md) · [`CHAT_REACT_LLM_AND_DATASETS.md`](./CHAT_REACT_LLM_AND_DATASETS.md) · [`PDF_COMPARISON_RESUME.md`](../../PDF_COMPARISON_RESUME.md)

---

## Map: mermaid nodes covered by this plan

| Mermaid node | Plan step(s) |
|--------------|----------------|
| `USER` → `IN` | Step 8 (API accepts message) |
| `PROF` → `AGENT` | Step 7 (load profile into agent state) |
| `AGENT` (LLM + 2 tools) | Steps 5–6 |
| `T1` Think | Step 9 |
| `A1` Act | Step 9 |
| `TOOL_MEAL` / `TOOL_ING` | Steps 3–4 |
| `O1` Observe | Step 9 |
| `ROUTE` Tool used? | Step 10 (verify) |

---

## Step 0 — Prerequisites (one-time)

**What:** Machine and accounts ready.

**How:**

1. Python **3.11** installed locally (same as PDF 1).
2. Create **OpenAI API key** (primary LLM) — store only in backend `.env`, never in React.
3. Optional: **watsonx** credentials if you want PDF 1 parity later (`project_id`, API key from Skills Network).
4. Optional: **USDA FDC API key** ([signup](https://fdc.nal.usda.gov/api-key-signup.html)) for meal fallback (can defer until Step 4).
5. Kaggle account to download **Food.com** `RAW_recipes.csv` (or use HF subset later).
6. Open **`SN Lab Editor.pdf`** Part 1 Task 1.B — copy the **`wget` URL** for `FoodDataSet.json`.

**Done when:** You can run `python3.11 --version` and you have keys/files paths written down.

---

## Step 1 — Backend project layout

**What:** A Python service separate from `profile-ui` (client stays React + Vite).

**How:**

1. Create folder e.g. `food_assistant/backend/` (name is your choice).
2. Add `requirements.txt` with PDF 1 pins where relevant:
   - `chromadb`, `sentence-transformers`, `numpy`, `scipy`
   - `fastapi`, `uvicorn`, `pydantic`
   - `langchain` / `langchain-openai` (or `ibm-watsonx-ai` if watsonx)
   - `python-dotenv`
3. Add `.env.example` listing `OPENAI_API_KEY`, `FDC_API_KEY`, `LLM_PROVIDER`.
4. Add `.gitignore` for `.env`, `__pycache__`, `data/chroma/`, large CSVs.
5. Create empty dirs: `data/raw/`, `data/chroma/`, `app/tools/`, `app/agent/`.

**Done when:** `pip install -r requirements.txt` succeeds in a venv.

**Mermaid:** Not on graph yet — foundation for `AGENT` and tools.

---

## Step 2 — Download and inspect datasets

**What:** Raw files on disk before Chroma.

**How:**

1. **FoodDataSet.json** — `wget` or browser download from PDF 1 URL → `data/raw/FoodDataSet.json`.
2. **Food.com** — download `RAW_recipes.csv` from Kaggle → `data/raw/RAW_recipes.csv`.
3. Open JSON/CSV samples; confirm fields match [`tech_stack.md`](../../drafts/memory/tech_stack.md):
   - FoodDataSet: `food_name`, `food_ingredients`, `cuisine_type`, calories, nutritional factors.
   - Food.com: `name`, `id`, `ingredients`, `steps`, `minutes`, `nutrition`.
4. Decide dev subset: e.g. first **50k** Food.com rows with non-empty `steps` and `ingredients`.

**Done when:** Both files exist and you’ve documented row counts and 2–3 sample records in a note.

**Mermaid:** Feeds `TOOL_MEAL` and `TOOL_ING` databases.

---

## Step 3 — Normalize data (ETL, no LLM)

**What:** One internal schema for foods and one for recipes.

**How:**

1. Write a **one-off ingest script** (or notebook) that:
   - Loads FoodDataSet → list of **food records** with: `id`, `name`, `ingredients[]`, `cuisine`, `calories_per_100g` (convert from per-serving if needed), `protein`, `carbs`, `fat` (parse from `food_nutritional_factors`).
   - Loads Food.com subset → **recipe records** with: `recipe_id`, `title`, `ingredients[]`, `steps[]`, `minutes`, macros per 100g (convert from `nutrition` column).
2. Save cleaned files: `data/processed/foods.parquet` (or `.jsonl`) and `data/processed/recipes.parquet`.
3. Build **search text** per row (PDF 1 style): name + ingredients + cuisine/tags concatenated — used as Chroma document body.
4. For pantry logic: normalize ingredient strings (lowercase, trim, simple singular) in a column `ingredients_norm[]`.

**Done when:** Processed files load in Python; spot-check one steak-like food and one egg-spinach recipe.

**Mermaid:** Data layer under `TOOL_MEAL` / `TOOL_ING`.

---

## Step 4 — Chroma index (PDF 1 pattern)

**What:** Persistent vector DB the tools will query.

**How:**

1. Mirror PDF 1 `shared_functions` behavior conceptually:
   - Embedding model: **`all-MiniLM-L6-v2`**.
   - Distance: **cosine** / HNSW as in lab.
2. Create **two collections**:
   - `foods_lab` ← processed FoodDataSet.
   - `recipes_foodcom` ← processed Food.com.
3. For each record: `collection.add(ids, documents, metadatas)` with metadata for filters (`cuisine`, `calories`, `recipe_id`, `ingredients` as string or count).
4. Store Chroma persist path under `data/chroma/`.
5. Smoke test in Python REPL:
   - Query `foods_lab` with “grilled chicken”.
   - Query `recipes_foodcom` with “eggs spinach feta”.
6. Confirm results return in &lt; 2 s locally.

**Done when:** Two collections exist and manual queries return sensible top-5.

**Mermaid:** Enables `TOOL_MEAL` and `TOOL_ING` to “dig on vector search database”.

---

## Step 5 — Implement the two tools (pure Python functions first)

**What:** Callable tools with **fixed JSON output** — no ReAct yet.

### 5a — `meal_lookup`

**How:**

1. Input schema (Pydantic): `meal_name: str`, optional `profile_id`.
2. Embed `meal_name` → query `foods_lab` top **5**; take best match if similarity above threshold.
3. If weak match → call **USDA FDC search** (optional in v1: skip and return “not found”).
4. Load profile from same store as React (`users.json` via shared path or API later): `weightGoal`, targets.
5. Output JSON: dish name, per 100g kcal/protein/carbs/fat, cuisine, `diet_fit` (rule-based: compare to goal), 2–3 fact strings, `source_id`.

### 5b — `pantry_match`

**How:**

1. Input: `ingredients: list[str]`, optional `profile_id`, optional filters.
2. Parse user ingredients to normalized set.
3. Query `recipes_foodcom` semantically (Chroma) with joined ingredient string; fetch top **30** candidates.
4. Re-rank in Python: score = |pantry ∩ recipe_ingredients| / |recipe_ingredients|; keep **top 10**.
5. For each: compute **missing_ingredients** = recipe − pantry.
6. Output JSON: list of 10 `{ recipe_id, title, match_score, missing_ingredients[] }`.

**Done when:** From terminal you can call `meal_lookup("steak frites")` and `pantry_match(["egg","spinach","feta"])` and print valid JSON.

**Mermaid:** `TOOL_MEAL` and `TOOL_ING` nodes work in isolation.

---

## Step 6 — Register tools for the LLM (schemas only)

**What:** Tool definitions the agent will see at **Act** time.

**How:**

1. Write JSON Schema / OpenAI function definitions for exactly two tools:
   - `meal_lookup`
   - `pantry_match`
2. Descriptions must say **when** to use each (meal name vs ingredient list).
3. Map names to Python functions from Step 5.
4. Do **not** expose `recipe_detail` yet (that’s Phase 2, after user pick).

**Done when:** You have a list of 2 tools you can pass to LangChain `bind_tools` or OpenAI `tools` parameter.

**Mermaid:** Part of `AGENT` (“LLM + 2 tools”).

---

## Step 7 — Load profile into agent context

**What:** `PROF` on the graph — profile reaches the agent before Think.

**How:**

1. Define how backend reads profile: same `users.json` as Vite (read file or duplicate API).
2. Build a **profile snippet** string or object for the system prompt:
   - Daily targets: calories, protein, carbs, fat.
   - `weightGoal`: lose / maintain / gain.
   - Optional: `consumed` so far today.
3. Pass `profile_id` from future React request body (for now hardcode test user id from `users.json`).

**Done when:** Given `profile_id`, you can print the snippet used in prompts.

**Mermaid:** `PROF` → `AGENT`.

---

## Step 8 — HTTP entry: user message in

**What:** `USER` → `IN` — backend receives chat input.

**How:**

1. Add FastAPI route `POST /api/v1/chat` (non-streaming is enough for this milestone).
2. Pydantic body: `message: str`, `profile_id: str`, optional `thread_id`.
3. Return for now: debug JSON (later SSE).
4. From React: optional later — for this milestone test with **curl** or **Postman** only.

**Done when:** `curl -X POST ... -d '{"message":"I have eggs and spinach","profile_id":"..."}'` returns 200.

**Mermaid:** `IN` → `AGENT`.

---

## Step 9 — ReAct Phase 1 loop (Think → Act → Observe, max 3)

**What:** `T1` → `A1` → `TOOL_*` → `O1` loop.

**How:**

1. **System prompt:** You are a food assistant; you have two tools; you must use a tool before inventing recipes; include profile snippet.
2. **User message:** Raw `IN` text.
3. **Iteration 1:**
   - **Think:** Send messages + tool defs to **gpt-4o-mini** → model returns `tool_call` or text.
   - If text only and no tool → nudge (“call meal_lookup or pantry_match”) or iteration 2.
   - **Act:** Execute the chosen Python function with parsed arguments.
   - **Observe:** Append `role: tool` message with JSON result to conversation state.
4. **Iterations 2–3:** Repeat if model still wants another tool or clarification (e.g. wrong tool picked).
5. Cap at **3** iterations; then stop even if model wants more.
6. Log each step: thought, tool name, args, observation length.

**Done when:**

- Message *“I ate steak and fries”* → `meal_lookup` called → observation contains per 100g macros.
- Message *“eggs, spinach, feta”* → `pantry_match` called → observation contains 10 recipes + missing ingredients.

**Mermaid:** Full `REACT1` subgraph through `O1`.

---

## Step 10 — Verify “Tool used?” (`ROUTE`)

**What:** Confirm you can branch on which tool ran.

**How:**

1. After loop, set `tool_used = "meal" | "ingredients" | None` from last successful tool call.
2. In API response (debug), return:
   - `tool_used`
   - `tool_output` (full JSON)
   - `iterations_count`
3. Manual test matrix:

| Input | Expected tool |
|-------|----------------|
| “chicken tikka masala for dinner” | `meal_lookup` |
| “I have rice, beans, onion, pepper” | `pantry_match` |
| “steak frites” | `meal_lookup` |

4. Document failures (wrong tool, no tool in 3 tries) for prompt tuning later.

**Done when:** Response clearly shows which tool ran and valid tool payload — **you are at `ROUTE` on the mermaid graph.**

---

## What comes next (not in this plan)

| Mermaid | Next work |
|---------|-----------|
| `M_OUT` / `I_OUT` | Format tool JSON into user-friendly chat text |
| `M_SHOW` / `I_SHOW` | Wire React `ChatRecipesPage` to API |
| `I_PICK` → `REACT2` | `recipe_detail` tool + Phase 2 loop |
| `M_ASK` / `UPDATE` | Log meal + update `users.json` consumed |

---

## Suggested order checklist

```
[ ] 0  Prerequisites
[ ] 1  Backend layout
[ ] 2  Download datasets
[ ] 3  Normalize ETL
[ ] 4  Chroma index
[ ] 5  meal_lookup + pantry_match functions
[ ] 6  Tool schemas for LLM
[ ] 7  Profile in prompt
[ ] 8  POST /api/v1/chat
[ ] 9  ReAct loop (3 iter)
[ ] 10 ROUTE verification
```

**Estimated effort:** Steps 2–4 are the longest (data + Chroma). Steps 9–10 are shorter if tools work in isolation.

---

*Plan only — no code changes in this repository step.*
