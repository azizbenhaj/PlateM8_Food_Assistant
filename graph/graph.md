# Food Assistant — pipeline graph (steps only)

Profile login, daily intake rings, then **2 pipelines**.

**Preview:** `Cmd + Shift + V` on this file.

```mermaid
flowchart TB
    USER((User))

    subgraph AUTH["Before app — profile & daily tracking"]
        LOGIN{"Sign in or<br/>sign up?"}
        SIGNIN["Sign in"]
        SIGNUP["Sign up"]
        PROFILE{"Profile"}
        NEWPROF["Create profile<br/>set daily targets:<br/>calories · protein · carbs · fat"]
        PICKPROF["Select existing profile"]
        DASH["Home — daily intake rings<br/>4 circles fill as user logs food eaten"]
        SAVE["Meals saved to profile history"]
        LOGIN -->|Returning| SIGNIN --> PICKPROF
        LOGIN -->|New| SIGNUP --> NEWPROF
        NEWPROF --> DASH
        PICKPROF --> DASH
    end

    USER --> LOGIN

    DASH --> CHOOSE{"What do you need?"}

    subgraph PIPE1["Pipeline 1 — Chat + recipe recommendations"]
        P1_IN["1. User input<br/>what they want + optional<br/>ingredients list / items on hand"]
        P1_PARSE["2. Understand request<br/>preferences + available items"]
        P1_SEARCH["3. Find matching foods<br/>from catalog"]
        P1_FILTER["4. Narrow results<br/>calories · cuisine · diet"]
        P1_ANSWER["5. Explained recommendations per match<br/>ingredients · calories · prep steps · recipe idea"]
        P1_SHOW["6. Show suggestions"]
        P1_LOG{"7. Log a choice<br/>to today's intake?"}
        P1_IN --> P1_PARSE --> P1_SEARCH --> P1_FILTER --> P1_ANSWER --> P1_SHOW --> P1_LOG
    end

    subgraph PIPE2["Pipeline 2 — Meal photo analysis"]
        P2_IN["1. Upload meal photo"]
        P2_ID["2. Recognize foods<br/>extract what the meal is"]
        P2_NUT["3. Nutrient breakdown + calories"]
        P2_HEALTH["4. Health evaluation + advice"]
        P2_FLAG["5. Flag unhealthy /<br/>hyper-caloric items"]
        P2_SHOW["6. Show report"]
        P2_LOG{"7. Log this meal<br/>to today's intake?"}
        P2_IN --> P2_ID --> P2_NUT --> P2_HEALTH --> P2_FLAG --> P2_SHOW --> P2_LOG
    end

    CHOOSE -->|Chat & recipes| P1_IN
    CHOOSE -->|Analyze my meal| P2_IN

    P1_LOG -->|Yes| UPDATE["Add to daily rings<br/>calories · protein · carbs · fat"]
    P2_LOG -->|Yes| UPDATE
    P1_LOG -->|No| DASH
    P2_LOG -->|No| DASH
    UPDATE --> SAVE
    SAVE --> DASH

    P1_SHOW -.->|optional| DASH
    P2_SHOW -.->|optional| DASH
```

## Flow summary

| Phase | Steps |
|-------|--------|
| **Auth** | Sign in / sign up → create profile (daily targets) or pick existing → home dashboard |
| **Dashboard** | 4 ring charts (calories, protein, carbs, fat) vs daily goals; fills when user logs food |
| **Pipeline 1** | Ask + optional pantry list → search → filter → explain with **ingredients, calories, steps, recipe** → optional log to rings |
| **Pipeline 2** | Photo → recognize meal → nutrients + calories → health advice → flag bad items → optional log to rings |

**Canonical source:** `graph.mermaid`

---

## Chat & recipes — ReAct agent (current design)

| Doc | Description |
|-----|-------------|
| [CHAT_REACT_STEP1.md](./CHAT_REACT_STEP1.md) | ReAct agent, two tools, log-to-profile |
| [CHAT_REACT_LLM_AND_DATASETS.md](./CHAT_REACT_LLM_AND_DATASETS.md) | **LLM API + dataset selection** (PDFs + web) |
| [CHAT_REACT_IMPLEMENTATION_PLAN.md](./CHAT_REACT_IMPLEMENTATION_PLAN.md) | **Step-by-step plan** up to first tool call |
| [chat-react-pipeline.mermaid](./chat-react-pipeline.mermaid) | **Canonical graph** — preview Cmd+Shift+V |
