# Food Assistant

An AI-powered personal nutrition tracker that combines conversational meal logging, photo analysis, and smart macro tracking.

---

## What it does

| Feature | Description |
|---|---|
| **AI Chat Agent** | Tell it what you ate in natural language — it looks up macros from a recipe database or USDA and logs the meal |
| **Recipe Search** | Finds the 10 closest matching recipes from a 200k+ recipe dataset using semantic search; shows ingredients, steps, and macros |
| **Analyze My Meal** | Take or upload a photo of your plate — GPT-4o vision detects each food item, USDA enriches the macros, and you can edit before saving |
| **Macro Rings** | Dashboard with live calorie, protein, carb, and fat progress rings that update on every meal save |
| **Smart Targets** | Auto-calculates daily calorie and macro targets using the Mifflin–St Jeor equation based on your age, weight, height, and activity |
| **Profile & Activity** | Edit photo, body metrics, per-sport weekly frequency, and weight goal |
| **Monthly Calendar** | Visualises daily intake history for the current month |
| **Email Notifications** | Sends a diet summary email (consumed vs. remaining) to the user's registered address on every meal save |

---

## Tech stack

**Frontend**
- React 19 + Vite
- Vanilla CSS (no UI framework)

**Backend** (Python 3.11, stdlib HTTP server)
- `openai` — GPT-4o for chat reasoning and meal photo vision
- `langchain` + `langchain-openai` — ReAct agent orchestration
- `chromadb` + `sentence-transformers` — semantic recipe retrieval
- `mcp` — MCP server exposing email notification as a tool
- USDA FoodData Central API — accurate per-100g nutritional data

---

## Setup

### 1. Clone and enter the project
```bash
git clone <your-repo-url>
cd food_assistant
```

### 2. Backend — Python environment
```bash
cd backend
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
```

### 3. Configure secrets
```bash
cp .env.example .env
# Edit .env and fill in:
#   OPENAI_API_KEY   → your OpenAI key
#   FDC_API_KEY      → free key from https://fdc.nal.usda.gov/api-guide.html
#   SMTP_USER        → your Gmail address
#   SMTP_PASS        → 16-char Google App Password
```

### 4. Build the recipe vector database (one-time)
```bash
cd backend
python3.11 scripts/etl.py      # processes raw CSV → recipes.jsonl
python3.11 scripts/ingest.py   # loads into ChromaDB
```
> Requires `data/raw/RAW_recipes.csv` — download the [Food.com Recipes dataset](https://www.kaggle.com/datasets/shuyangli94/food-com-recipes-and-user-interactions) and place it there.

### 5. Frontend — Node dependencies
```bash
cd profile-ui
npm install
```

---

## Run

From `profile-ui/`:
```bash
npm run start
```

This starts both servers simultaneously:
- **UI** → http://localhost:5173
- **API** → http://localhost:8000
