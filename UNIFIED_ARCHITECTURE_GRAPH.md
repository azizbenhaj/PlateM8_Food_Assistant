# Food Assistant — unified web platform (architecture graph only)

Three user-facing capabilities on one interface, informed by the three Skills Network PDFs and your target stack. **No implementation code** — pipelines, libraries, LLMs, and data sources only.

---

## 1. System overview (client–server + MCP-ready)

```mermaid
flowchart TB
    subgraph client [Client Layer]
        UI[Web UI — Gradio primary or React SPA]
        UI -->|HTTP/WS| GW[API Gateway — FastAPI]
    end

    subgraph server [Server Layer]
        GW --> R1[Feature 1 Router — RAG Chat]
        GW --> R2[Feature 2 Router — Vision Coach]
        GW --> R3[Feature 3 Router — NourishBot Agents]

        R1 --> ORCH1[LangGraph workflow — chat + retrieve]
        R2 --> ORCH2[LangGraph workflow — vision + advise]
        R3 --> ORCH3[CrewAI / LangGraph — multi-agent]

        ORCH1 --> MCP[MCP Server — optional tools bridge]
        ORCH2 --> MCP
        ORCH3 --> MCP

        MCP --> T1[Tools: Chroma query, calorie lookup, substitute DB]
        MCP --> T2[Tools: image encode, nutrition API]
        MCP --> T3[Tools: ingredient extract, recipe search, diet filter]
    end

    subgraph data [Data & Index Layer]
        T1 --> CHROMA[(ChromaDB)]
        T1 --> FAISS[(FAISS — optional secondary index)]
        T1 --> LI[LlamaIndex — optional orchestration over indexes]
        CHROMA --> EMB[sentence-transformers embeddings]
        T2 --> VSTORE[(Image / meal cache)]
        T3 --> RECIPE[(Recipe + ingredient stores)]
    end

    subgraph models [Model Layer — watsonx / cloud APIs]
        ORCH1 --> LLM1[Text LLM — RAG generation]
        ORCH2 --> LLM2[Vision LLM — plate analysis]
        ORCH3 --> LLM3[Text + Vision LLMs per agent]
    end

    UI -.->|alt: Flask serves templates| FLASK[Flask — legacy/BFF optional]
    FLASK -.-> GW
```

| Layer | Role | Primary libs |
|-------|------|----------------|
| Client | Tabs or routes: Chat · Photo Coach · NourishBot | **Gradio** (fast lab parity) or **React** + REST |
| API | REST/WebSocket, auth, upload, routing | **FastAPI**, **Pydantic** schemas |
| Orchestration | Stateful flows, retries, human-in-loop | **LangGraph**, **LangChain** (tools, prompts), **CrewAI** (agent crews) |
| Tools / MCP | Standardized tool calls for agents & graphs | **MCP** server exposing Chroma, nutrition DB, vision, recipe APIs |
| Retrieval | Semantic food search + optional second index | **ChromaDB**, **FAISS**, **LlamaIndex**, **sentence-transformers** |
| Optional BFF | Thin server for static + proxy | **Flask** (PDF 2 pattern) behind or beside FastAPI |

---

## 2. Three features mapped to PDF origins

```mermaid
flowchart LR
    subgraph pdf1 [PDF 1 — Food Search RAG]
        P1A[FoodDataSet.json]
        P1B[Chroma + filters]
        P1C[Granite RAG chat]
    end

    subgraph pdf2 [PDF 2 — Nutrition Coach]
        P2A[Image upload]
        P2B[Llama 4 Maverick vision]
        P2C[Calorie + macro estimate]
    end

    subgraph pdf3 [PDF 3 — NourishBot]
        P3A[Image + prefs + ingredients list]
        P3B[CrewAI crews + tools]
        P3C[Analysis vs Recipe workflows]
    end

    subgraph product [Your unified UI]
        F1[Benefit 1 — RAG Chatbot]
        F2[Benefit 2 — Healthy / Unhealthy + Substitutes]
        F3[Benefit 3 — NourishBot Analysis / Recipes]
    end

    P1A --> F1
    P1B --> F1
    P1C --> F1

    P2A --> F2
    P2B --> F2
    P2C --> F2

    P3A --> F3
    P3B --> F3
    P3C --> F3
```

---

## 3. Benefit 1 — RAG chatbot (calories, cuisine, region → suggestions)

**User intent:** natural language (“Italian under 400 cal”, “high protein lunch”) → top vector matches → explained recommendations.

```mermaid
flowchart TB
    U1[User message] --> UI1[Gradio Chat / React chat panel]
    UI1 --> API1[FastAPI /chat]
    API1 --> LG1[LangGraph: parse intent]

    LG1 --> EX1[Extract slots — calories max, cuisine, region, diet tags]
    EX1 --> RET1[Retrieve — ChromaDB similarity]
    RET1 --> FIL1[Metadata filter — cuisine_type, calories lte]
    FIL1 --> RERANK1[Optional — FAISS rerank or LlamaIndex postprocessor]

    RERANK1 --> CTX1[Build context — top-k food records]
    CTX1 --> GEN1[LLM generate — grounded recommendation]
    GEN1 --> VAL1[Pydantic — ChatResponse schema]
    VAL1 --> UI1

    subgraph libs1 [Libraries]
        L_CHROMA[ChromaDB]
        L_ST[sentence-transformers]
        L_LI[LlamaIndex — optional query engine]
        L_FAISS[FAISS — optional fast rerank]
        L_LC[LangChain — retriever interface]
        L_LG[LangGraph — nodes: parse, retrieve, generate]
        L_PD[Pydantic — slots + response]
        L_MCP1[MCP tool: chroma_search, filter_foods]
    end

    RET1 --- L_CHROMA
    RET1 --- L_ST
    RET1 --- L_LI
    RERANK1 --- L_FAISS
    LG1 --- L_LG
    VAL1 --- L_PD
```

| Stage | PDF 1 source | Libraries |
|-------|----------------|-----------|
| Embed & index foods | `shared_functions`, `FoodDataSet.json` | ChromaDB, sentence-transformers, numpy |
| Filtered search | `perform_filtered_similarity_search` | Chroma metadata `$and` |
| RAG answer | `enhanced_rag_chatbot` | LangGraph + text LLM; optional LlamaIndex for hybrid retrieval |
| API surface | New (your product) | FastAPI, Pydantic; UI via Gradio or React |

---

## 4. Benefit 2 — Photo coach (unhealthy detector + substitute + calories)

**User intent:** upload meal photo → estimate calories/macros → flag hyper-caloric items → suggest healthier swaps.

```mermaid
flowchart TB
    U2[User uploads image] --> UI2[Gradio Image / React upload]
    UI2 --> API2[FastAPI /analyze-meal]
    API2 --> LG2[LangGraph: vision pipeline]

    LG2 --> ENC[Encode image — base64 / PIL]
    ENC --> VIS[Vision LLM — identify foods + portions]
    VIS --> NUT[Calorie & macro estimator]
    NUT --> RULE[Heuristic thresholds — hyper-caloric flags]
    RULE --> SUB[Substitute advisor — retrieval from healthy-alternatives index]
    SUB --> GEN2[LLM — diet tips + explanation]
    GEN2 --> VAL2[Pydantic — MealAnalysis + SubstituteList]
    VAL2 --> UI2

    subgraph libs2 [Libraries]
        L_FLASK[Flask — optional BFF from PDF 2]
        L_FAST[FastAPI]
        L_PIL[Pillow]
        L_WX[ibm-watsonx-ai — vision chat]
        L_LC2[LangChain — multimodal chain]
        L_LG2[LangGraph — vision → score → advise]
        L_CHROMA2[ChromaDB — optional food-name → nutrition join]
        L_MCP2[MCP tools: vision_analyze, usda_lookup, substitute_search]
    end

    NUT --> DB2[(USDA / Open Food Facts / custom nutrition DB)]
    SUB --> ALT[(Substitute mapping DB — built from datasets)]
```

| Stage | PDF 2 source | Libraries |
|-------|----------------|-----------|
| Web upload | Flask `app.py`, `/generate` | FastAPI + Gradio (or Flask proxy) |
| Vision + calories | Llama 4 Maverick multimodal | watsonx vision; LangChain multimodal |
| Health / substitute logic | Your extension on PDF 2 output | LangGraph branch; Chroma or FAISS for “similar healthier item” |
| Structured output | New | Pydantic models for macros, flags, swaps |

---

## 5. Benefit 3 — NourishBot (prefs, ingredients list → analysis or recipes)

**User intent:** photo and/or ingredient list + dietary prefs → **Analysis** (nutrients) or **Recipe** (ideas) via cooperating agents.

```mermaid
flowchart TB
    U3[User: image + prefs + optional ingredient list] --> UI3[Gradio — workflow selector]
    UI3 --> API3[FastAPI /nourish]
    API3 --> ROUTE{Workflow?}

    ROUTE -->|Analysis| CREW_A[NourishBotAnalysisCrew]
    ROUTE -->|Recipe| CREW_R[NourishBotRecipeCrew]

    subgraph agents [CrewAI + LangGraph optional supervisor]
        CREW_A --> A1[Agent: vision / ingredient extract]
        A1 --> T_EXT[Tool: ExtractIngredientsTool]
        T_EXT --> T_NUT[Tool: NutrientAnalysisTool]
        T_NUT --> A2[Agent: health summarizer]
        CREW_R --> A3[Agent: dietary filter]
        A3 --> T_FIL[Tool: FilterIngredientsTool + DietaryFilterTool]
        T_FIL --> A4[Agent: recipe generator]
        A4 --> T_REC[Tool: recipe_search — LlamaIndex / Chroma]
    end

    agents --> VAL3[Pydantic TaskOutput models]
    VAL3 --> FMT[Markdown tables — Gradio display]
    FMT --> UI3

    subgraph libs3 [Libraries]
        L_CREW[CrewAI]
        L_LG3[LangGraph — optional crew supervisor]
        L_LC3[LangChain — tool wrappers]
        L_PD3[Pydantic — models.py pattern]
        L_GR[Gradio UI]
        L_MCP3[MCP: extract, filter, analyze, recipe_search]
        L_LI3[LlamaIndex — recipe corpus RAG]
        L_CHROMA3[ChromaDB — recipe/ingredient index]
    end
```

| Stage | PDF 3 source | Libraries |
|-------|----------------|-----------|
| Multi-agent | `crew.py`, `tools.py`, YAML agents/tasks | CrewAI, Pydantic |
| UI | Gradio `app.py` | Gradio + FastAPI backend |
| Ingredient list path | Your extension | Same tools, text input instead of vision-only |
| Recipe RAG | Extension | LlamaIndex or Chroma over recipe dataset |

---

## 6. Unified request flow (single app, three routes)

```mermaid
flowchart TB
    USER[User — one web app]

    USER --> TAB1[/chat — Benefit 1]
    USER --> TAB2[/coach — Benefit 2]
    USER --> TAB3[/nourish — Benefit 3]

    TAB1 --> FAST[FastAPI]
    TAB2 --> FAST
    TAB3 --> FAST

    FAST --> G1[LangGraph #1 RAG]
    FAST --> G2[LangGraph #2 Vision Coach]
    FAST --> G3[CrewAI / LangGraph #3 Agents]

    G1 --> CHROMA[(ChromaDB — foods)]
    G1 --> LLM_T[Text LLM]

    G2 --> LLM_V[Vision LLM]
    G2 --> NUT_DB[(Nutrition DB)]
    G2 --> SUB_DB[(Substitutes index)]

    G3 --> LLM_V
    G3 --> LLM_T
    G3 --> RECIPE_IX[(Recipe index — Chroma / FAISS / LlamaIndex)]

    G1 & G2 & G3 --> MCP_SRV[MCP Server — shared tools]
```

---

## 7. Library assignment matrix (where each concept lives)

```mermaid
flowchart LR
    subgraph benefit [Benefit]
        B1[1 RAG Chat]
        B2[2 Photo Coach]
        B3[3 NourishBot]
    end

    subgraph lib [Library]
        GR[Gradio]
        FA[FastAPI]
        FL[Flask]
        CH[ChromaDB]
        ST[sentence-transformers]
        FAIS[FAISS]
        LI[LlamaIndex]
        LC[LangChain]
        LG[LangGraph]
        CR[CrewAI]
        PD[Pydantic]
        MCP[MCP]
        WX[watsonx / cloud LLM APIs]
    end

    B1 --> CH & ST & LG & LC & FA & PD & MCP & WX
    B1 -.-> LI & FAIS

    B2 --> LG & LC & FA & GR & PD & MCP & WX & FL
    B2 -.-> CH

    B3 --> CR & LG & LC & GR & FA & PD & MCP & WX
    B3 --> CH & LI & FAIS
```

| Library | Benefit 1 | Benefit 2 | Benefit 3 | Role |
|---------|:---------:|:---------:|:---------:|------|
| **Gradio** | ○ chat UI | ● image UI | ● workflows | Fast unified prototype UI |
| **React** | ● production chat | ● upload | ● forms | Production front-end (client) |
| **FastAPI** | ● | ● | ● | Main API server |
| **Flask** | — | ○ BFF | — | Optional PDF-2-style thin server |
| **ChromaDB** | ● | ○ join | ● recipes | Primary vector store (foods, recipes) |
| **sentence-transformers** | ● | — | ○ | Food/recipe text embeddings |
| **FAISS** | ○ rerank | ○ substitutes | ○ recipes | Large-scale or fast local ANN |
| **LlamaIndex** | ○ | — | ● recipes | Recipe RAG, query engines |
| **LangChain** | ● tools | ● multimodal | ● tools | Chains, retrievers, tool defs |
| **LangGraph** | ● | ● | ● supervisor | Stateful pipelines per feature |
| **CrewAI** | — | — | ● | Multi-agent Analysis / Recipe |
| **Pydantic** | ● | ● | ● | All API + agent I/O |
| **MCP** | ● | ● | ● | Expose tools to agents/graphs |
| **Agents** | 1 assistant | 1–2 nodes | 3+ agents | PDF 3 crews + graph nodes |
| **Client–server** | ● | ● | ● | React/Gradio → FastAPI → backends |

● = primary · ○ = optional · — = not needed

---

## 8. MCP tools catalog (shared server)

```mermaid
flowchart TB
    MCP[MCP Server]

    MCP --> T_search[chroma_food_search]
    MCP --> T_filter[chroma_filter_calories_cuisine]
    MCP --> T_rag[build_rag_context]

    MCP --> T_vision[analyze_meal_image]
    MCP --> T_usda[nutrition_lookup]
    MCP --> T_sub[healthy_substitute_search]

    MCP --> T_extract[extract_ingredients_from_image]
    MCP --> T_diet[filter_by_dietary_prefs]
    MCP --> T_analyze[nutrient_analysis]
    MCP --> T_recipe[recipe_ideas_rag]

    T_search --> CHROMA[(ChromaDB)]
    T_filter --> CHROMA
    T_recipe --> RECIPE[(Recipe index)]
    T_sub --> ALT[(Substitute DB)]
    T_usda --> USDA[(USDA / OFF API)]
```

| MCP tool | Used by | Data |
|----------|---------|------|
| `chroma_food_search` | Benefit 1 | Food catalog embeddings |
| `chroma_filter_calories_cuisine` | Benefit 1 | Metadata filters |
| `analyze_meal_image` | Benefit 2, 3 | User image |
| `nutrition_lookup` | Benefit 2, 3 | USDA / Open Food Facts |
| `healthy_substitute_search` | Benefit 2 | Substitute + food indexes |
| `extract_ingredients_from_image` | Benefit 3 | Vision LLM + tools |
| `filter_by_dietary_prefs` | Benefit 3 | Rules + LLM |
| `recipe_ideas_rag` | Benefit 3 | Recipe corpus (Chroma/LlamaIndex) |

---

## 9. LLM suggestions (best fit per benefit)

```mermaid
flowchart LR
    subgraph b1 [Benefit 1 — Text RAG]
        B1M[Strong instruction-following text model]
    end

    subgraph b2 [Benefit 2 — Vision + advice]
        B2M[Multimodal vision-instruct]
    end

    subgraph b3 [Benefit 3 — Agents]
        B3V[Vision — ingredient ID]
        B3T[Text — recipes + analysis prose]
    end

    B1M --> IBM1[IBM Granite 3.x / 8B instruct — PDF 1]
    B1M --> ALT1[Meta Llama 3.1 8B/70B Instruct]
    B1M --> ALT2[Mixtral 8x7B — fast tool use]

    B2M --> IBM2[Meta Llama 4 Maverick FP8 — PDF 2]
    B2M --> ALT3[Llama 3.2 90B Vision — PDF 3 prereq]
    B2M --> ALT4[GPT-4o / Claude 3.5 Sonnet — best plate ID]

    B3V --> IBM2
    B3T --> IBM3[Granite 3.1 — PDF 3 agent note]
    B3T --> ALT1
```

| Benefit | Primary (IBM Skills Network) | Strong alternatives | Why |
|---------|------------------------------|---------------------|-----|
| **1 RAG chat** | `ibm/granite-3-8b-instruct` or `granite-8b-code-instruct` | Llama 3.1 8B Instruct, Mistral Small | Cheap, good at structured short answers over context |
| **2 Photo coach** | `meta-llama/llama-4-maverick-17b-128e-instruct-fp8` | Llama 3.2 90B Vision, GPT-4o, Claude 3.5 Sonnet | Needs reliable food ID + portion reasoning from images |
| **3 Agents** | Vision: Llama 3.2 90B Vision; Text: Granite 3.1 | GPT-4o + GPT-4o-mini split; Claude Haiku/Sonnet | Vision for extract; text for recipes/long analysis |
| **Routing / slots** | Small model or rules | Granite 3.2 2B, Llama 3.2 3B | Parse calories/cuisine from chat cheaply |
| **Embeddings** | `all-MiniLM-L6-v2` (PDF 1) | `bge-small-en`, `e5-small` | Same role as sentence-transformers in Chroma |

**Deployment note:** Keep **text** and **vision** models separate; do not use code-instruct Granite for vision. Use one **embedding model** across Chroma + FAISS + LlamaIndex for consistency.

---

## 10. Datasets (recipes, calories, ingredients, images)

```mermaid
flowchart TB
    subgraph b1data [Benefit 1 — Chat / RAG]
        D1[FoodDataSet.json — PDF 1 lab]
        D2[Open Food Facts — products + nutrients]
        D3[USDA FoodData Central — branded + SR Legacy]
        D4[RecipeNLG / Food.com — text for cuisine tags]
    end

    subgraph b2data [Benefit 2 — Photo coach]
        D5[USDA FDC — calorie/macros lookup]
        D6[Open Food Facts — barcode-style nutrients]
        D7[Food-101 / UEC-FoodPix — vision fine-tune optional]
        D8[Custom substitute table — high-cal → healthier mapping]
    end

    subgraph b3data [Benefit 3 — NourishBot]
        D9[Recipe1M+ / Epicurious / USDA recipes]
        D10[Ingredient lists — Food.com, Open Recipes]
        D11[Dietary rules — vegan/keto/gluten ontologies]
        D12[User image — runtime only]
    end

    D1 --> CHROMA[(ChromaDB index)]
    D2 --> CHROMA
    D3 --> NUT[(Nutrition API / local DB)]
    D5 --> NUT
    D6 --> NUT
    D8 --> SUB[(Substitute index)]
    D9 --> RECIPE[(Recipe vector index)]
    D10 --> RECIPE
```

| Dataset | Type | Use in platform | License / notes |
|---------|------|-----------------|-----------------|
| **FoodDataSet.json** (IBM lab) | Structured JSON foods | Benefit 1 core index (PDF 1) | Course/lab URL |
| **USDA FoodData Central** | Nutrients, portions | Benefits 1–3 calorie truth | Public domain API |
| **Open Food Facts** | Products, macros | Benefits 2–3 lookup | ODbL |
| **RecipeNLG / Food.com** | Recipes + ingredients | Benefit 3 recipe RAG | Check license |
| **Spoonacular API** | Recipes, substitutes | Benefits 2–3 (API) | Commercial API |
| **Edamam** | Nutrition + recipes | Benefits 2–3 (API) | API key |
| **Food-101** | Food images (101 classes) | Benefit 2 eval / optional train | Academic |
| **UEC-FoodPix / ISIA Food-500** | Meal images | Vision benchmarking | Research |
| **Nutrition5k / MenuNut** | Dish calories from images | Benefit 2 calibration | Research |
| **Hyper-calorie / swap KB** | Curated rules you build | Benefit 2 substitutes | Internal |
| **Skills Network NourishBot repo** | Reference agents/YAML | Benefit 3 pattern only (PDF 3) | GitHub |

**Indexing strategy (graph):**

```mermaid
flowchart LR
    RAW[Raw datasets] --> ETL[ETL — normalize schema Pydantic]
    ETL --> CHROMA_F[Chroma — foods + recipes text]
    ETL --> FAISS_F[FAISS — optional million-scale]
    ETL --> SQL[(SQL — USDA IDs, portions)]
    CHROMA_F --> LI_Q[LlamaIndex — recipe Q&A]
    SQL --> MCP_NUT[MCP nutrition_lookup]
```

---

## 11. Data schema touchpoints (Pydantic — no code, names only)

```mermaid
classDiagram
    class FoodRecord {
        food_id
        name
        description
        calories
        cuisine
        region
        ingredients
        tags
    }

    class ChatRequest {
        message
        max_calories
        cuisine
        region
    }

    class ChatResponse {
        answer
        top_matches
        filters_applied
    }

    class MealAnalysis {
        items_detected
        total_calories
        macros
        hyper_caloric_flags
        substitutes
        tips
    }

    class NourishRequest {
        image_optional
        ingredients_list
        dietary_prefs
        workflow
    }

    class NourishResponse {
        analysis_table
        recipe_ideas
        filtered_ingredients
    }

    ChatRequest --> ChatResponse : Benefit 1
    MealAnalysis : Benefit 2
    NourishRequest --> NourishResponse : Benefit 3
    FoodRecord --> ChatResponse
```

---

## 12. Suggested build order (pipeline phases — still no code)

```mermaid
flowchart TD
    P0[Phase 0 — FastAPI + Pydantic + Chroma + FoodDataSet]
    P1[Phase 1 — Benefit 1 LangGraph RAG chat]
    P2[Phase 2 — Gradio shell — 3 tabs]
    P3[Phase 3 — Benefit 2 vision + nutrition DB + substitutes]
    P4[Phase 4 — Benefit 3 CrewAI + tools + recipe index]
    P5[Phase 5 — MCP unify tools]
    P6[Phase 6 — React client optional]
    P7[Phase 7 — FAISS / LlamaIndex scale-up]

    P0 --> P1 --> P2 --> P3 --> P4 --> P5 --> P6 --> P7
```

---

## 13. One-page master graph (everything)

```mermaid
flowchart TB
    subgraph UI [Presentation]
        GR[Gradio 3 tabs]
        RE[React optional]
    end

    subgraph API [FastAPI Server]
        R_CHAT[/chat]
        R_COACH[/coach]
        R_NOURISH[/nourish]
    end

    subgraph ORCH [Orchestration]
        LG1[LangGraph RAG]
        LG2[LangGraph Vision Coach]
        CR3[CrewAI NourishBot]
        MCP[MCP Tools]
    end

    subgraph RET [Retrieval]
        CH[ChromaDB]
        ST[sentence-transformers]
        FAISS[FAISS]
        LIX[LlamaIndex]
    end

    subgraph DATA [Datasets]
        FD[FoodDataSet + USDA + OFF]
        REC[Recipe corpora]
        SUB[Substitute KB]
        IMG[User images]
    end

    subgraph LLM [Models]
        LT[Text LLM — Granite / Llama instruct]
        LV[Vision LLM — Maverick / Llama Vision / GPT-4o]
    end

    GR --> API
    RE --> API
    R_CHAT --> LG1
    R_COACH --> LG2
    R_NOURISH --> CR3

    LG1 --> MCP
    LG2 --> MCP
    CR3 --> MCP

    MCP --> CH
    MCP --> FAISS
    MCP --> LIX
    CH --> ST
    LIX --> CH

    MCP --> DATA
    LG1 --> LT
    LG2 --> LV
    CR3 --> LV
    CR3 --> LT

    IMG --> LV
    FD --> CH
    REC --> CH
    REC --> LIX
    SUB --> FAISS
```

---

*Document location: `food_assistant/UNIFIED_ARCHITECTURE_GRAPH.md` — architecture and graphs only; implementation lives elsewhere.*
