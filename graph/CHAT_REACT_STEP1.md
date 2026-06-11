# Chat & recipes — ReAct agent (design)

**Graph:** [`chat-react-pipeline.mermaid`](./chat-react-pipeline.mermaid) — preview with **Cmd + Shift + V**.

---

## Overview

1. **User input** — pantry ingredients *or* a meal (“I ate steak with pommes frites”).
2. **ReAct agent** — one **LLM** + **two tools**. The LLM picks a tool, sees the result, and repeats (**up to 3 iterations** per phase).
3. **Tool output** → shown in chat.
4. **Ingredients path** — user **picks one** of 10 recipes → **second LLM phase** (again up to 3 ReAct iterations) → full recipe + diet feedback → offer **log**.
5. **Meal path** — tool returns dish facts → offer **log** (optional photo).
6. **If user logs** — compute macros for the portion eaten → **add to profile** `consumed` (calories, protein, carbs, fat) vs daily **targets**.

---

## ReAct agent (core loop)

| Step | What happens |
|------|----------------|
| **Think** | LLM decides: `meal_lookup` or `pantry_match`, or enough info to answer |
| **Act** | Call exactly one tool |
| **Observe** | Tool result returned into context |
| **Repeat** | Max **3** times, then must respond to user |

**Phase 1** — right after user message.  
**Phase 2** — only on **ingredients path**, after user selects a recipe (second LLM pass, same 3-iteration cap).

---

## Tool 1 — `meal_lookup`

**When:** User names a dish / what they ate.

**Does:** Find dish in vector or nutrition DB.

**Returns:**

- Dish name (matched)
- Per **100 g**: calories, protein, carbs, fat
- **Cuisine**
- **Diet fit** vs profile `weightGoal` and daily targets
- Short **facts** and **recommendations**

**Then:** Ask **“Log this meal?”** → if yes → portion (grams) → optional **photo** → **update profile intakes**.

---

## Tool 2 — `pantry_match`

**When:** User lists ingredients they have.

**Does:** Vector search (Chroma + embeddings); rank by how many pantry items each recipe covers.

**Returns:**

- **Top 10** recipes
- Per recipe: **missing ingredients** flagged

**Then:** User **selects one** → Phase 2 LLM → full recipe card:

- All ingredients (shopping list)
- Preparation **steps**
- **Time** to prepare
- Per **100 g** macros
- **Diet feedback** for this profile

**Then:** Ask **“Log as meal you’re preparing?”** → if yes → portion → **update profile intakes**.

---

## Profile update (both paths)

```
new_consumed = current_consumed + meal_macros_for_portion
```

Rings on dashboard = `consumed` vs `targets` (calories, protein, carbs, fat).

---

## LLM & datasets (selected)

**Full rationale, PDF mapping, download checklist:**  
→ **[CHAT_REACT_LLM_AND_DATASETS.md](./CHAT_REACT_LLM_AND_DATASETS.md)**

| Piece | Choice |
|-------|--------|
| ReAct LLM | **OpenAI `gpt-4o-mini`** (optional **watsonx** `granite-3-3-8b-instruct` for lab) |
| Embeddings | **`all-MiniLM-L6-v2`** + **ChromaDB** (PDF 1 — not an LLM) |
| Recipes + steps | **Food.com `RAW_recipes`** subset |
| Meal / dish index | **`FoodDataSet.json`** (PDF 1 wget) |
| Per 100 g fallback | **USDA FoodData Central API** |

---

*Design only — backend ingest not implemented yet.*
