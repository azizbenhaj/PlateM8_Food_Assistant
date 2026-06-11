"""
ReAct agent — meal_lookup + pantry_match tools.

Speed optimisations:
  - max_iterations = 2  (tool call + final answer, no extra loops)
  - executor cached after first build (no repeated LLM/prompt setup)
  - prompt hardcoded locally (no hub.pull network call)
  - fallback formatter skips the 2nd LLM call when it returns a stub
"""

import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv
from langchain_openai import ChatOpenAI
from langchain.tools import tool
from langchain.agents import create_react_agent, AgentExecutor
from langchain.prompts import PromptTemplate

load_dotenv(Path(__file__).parents[2] / ".env")

sys.path.insert(0, str(Path(__file__).parents[2]))
from app.tools.meal_lookup import meal_lookup as _meal_lookup
from app.tools.pantry_match import pantry_match as _pantry_match


# ── Profile shared with tools ─────────────────────────────────────────────────
_current_profile: dict = {}


# ── LangChain tool wrappers ───────────────────────────────────────────────────
@tool
def meal_lookup(meal_name: str) -> str:
    """
    Use this when the user names a dish or meal they ate or want to eat.
    Input: the dish name (e.g. 'chicken tikka masala', 'steak frites').
    Returns: calories, protein, fat, carbs per serving, cuisine info, and diet feedback.
    """
    print(f"\n[TOOL] meal_lookup  →  {meal_name!r}")
    result = _meal_lookup(meal_name, profile=_current_profile)
    print(f"[TOOL] meal_lookup  ←  {result.get('title', '?')}  {result.get('calories')} kcal")
    return json.dumps(result)


@tool
def pantry_match(ingredients: str) -> str:
    """
    Use this when the user lists ingredients they have at home.
    Input: comma-separated ingredients (e.g. 'eggs, spinach, feta, garlic').
    Returns: top 10 matching recipes with overlap score and missing ingredients.
    """
    items = [i.strip().strip("'\"") for i in ingredients.split(",") if i.strip()]
    print(f"\n[TOOL] pantry_match  →  {items}")
    result = _pantry_match(items)
    print(f"[TOOL] pantry_match  ←  {len(result.get('matches', []))} recipes")
    return json.dumps(result)


TOOLS = [meal_lookup, pantry_match]


# ── Local ReAct prompt (no hub.pull — saves ~1-2 s on every cold start) ───────
_REACT_PROMPT = PromptTemplate.from_template(
    "Answer the question using the tools below. "
    "Call exactly ONE tool then write the Final Answer immediately.\n\n"
    "Tools available:\n{tools}\n\n"
    "Format:\n"
    "Question: the input\n"
    "Thought: which tool fits?\n"
    "Action: tool name — one of [{tool_names}]\n"
    "Action Input: the tool argument\n"
    "Observation: tool result\n"
    "Thought: I have the answer\n"
    "Final Answer: full answer with all details\n\n"
    "Begin!\n\n"
    "Question: {input}\n"
    "Thought:{agent_scratchpad}"
)


# ── Cached executor — built once, reused for every request ───────────────────
_executor: AgentExecutor | None = None


def _get_executor() -> AgentExecutor:
    global _executor
    if _executor is None:
        print("[AGENT] Building executor (first request)…")
        llm = ChatOpenAI(
            model="gpt-4o-mini",
            temperature=0,
            api_key=os.getenv("OPENAI_API_KEY"),
            streaming=False,
            timeout=60,
            max_tokens=150,   # cap output → short Final Answer → fallback formatter takes over
        )
        agent = create_react_agent(llm=llm, tools=TOOLS, prompt=_REACT_PROMPT)
        _executor = AgentExecutor(
            agent=agent,
            tools=TOOLS,
            max_iterations=2,          # 1 tool call + 1 final answer
            verbose=True,
            handle_parsing_errors=True,
            return_intermediate_steps=True,
            early_stopping_method="force",       # stop cleanly when iteration limit hit
        )
        print("[AGENT] Executor ready.")
    return _executor


# ── Fallback formatter — used when LLM writes a stub Final Answer ─────────────
def _format_tool_result(tool_used: str, data: dict) -> str:
    if tool_used == "pantry_match":
        matches = data.get("matches", [])
        pantry  = data.get("pantry", [])
        lines   = [f"Here are {len(matches)} recipes matching your pantry "
                   f"({', '.join(pantry)}):\n"]
        for i, m in enumerate(matches, 1):
            lines.append(f"{i}. {m['title']}")
            lines.append(
                f"   Overlap {m['overlap_pct']}% | "
                f"{m['minutes']} min | "
                f"{m['calories']} kcal | "
                f"P {m['protein_g']}g  C {m['carbs_g']}g  F {m['fat_g']}g"
            )
            if m.get("missing"):
                lines.append(f"   Missing: {', '.join(m['missing'])}")
            lines.append("")
        return "\n".join(lines)

    if tool_used == "meal_lookup":
        return (
            f"{data.get('title', 'Meal')}\n"
            f"Calories: {data.get('calories')} kcal | "
            f"Protein: {data.get('protein_g')}g | "
            f"Carbs: {data.get('carbs_g')}g | "
            f"Fat: {data.get('fat_g')}g\n"
            f"Time: {data.get('minutes')} min | "
            f"Diet feedback: {data.get('diet_fit', 'N/A')}"
        )

    return json.dumps(data, indent=2)


# ── Public entry point ────────────────────────────────────────────────────────
def run(message: str, profile: dict | None = None) -> dict:
    global _current_profile
    _current_profile = profile or {}

    goal      = _current_profile.get("weight_goal", "maintain")
    cals      = _current_profile.get("targets", {}).get("calories", 2000)
    age       = _current_profile.get("age")
    weight_kg = _current_profile.get("weight_kg")
    height_cm = _current_profile.get("height_cm")

    print(f"\n{'='*60}")
    print(f"[REQUEST] {message[:100]}")
    print(f"[PROFILE] goal={goal}  calories={cals}  age={age}  weight={weight_kg}kg  height={height_cm}cm")

    profile_ctx = f"weight goal={goal}, daily calorie target={cals} kcal"
    if age:
        profile_ctx += f", age={age} yrs"
    if weight_kg:
        profile_ctx += f", weight={weight_kg} kg"
    if height_cm:
        profile_ctx += f", height={height_cm} cm"

    augmented = (
        f"{message}\n\n"
        f"[User profile: {profile_ctx}]"
    )

    executor = _get_executor()
    print("[AGENT] Invoking…")
    result = executor.invoke({"input": augmented})
    output = result.get("output", "")

    # Collect tool used + raw observation
    tool_used        = "none"
    last_observation = ""
    for step in result.get("intermediate_steps", []):
        action = step[0]
        if hasattr(action, "tool"):
            tool_used        = action.tool
            last_observation = step[1]

    print(f"[RESULT] tool={tool_used}  output_len={len(output)}")
    print(f"[RESULT] {output[:200]}")
    print(f"{'='*60}\n")

    # If LLM wrote a stub final answer, format the raw tool output directly
    raw_data = None
    if last_observation:
        try:
            raw_data = json.loads(last_observation)
        except Exception:
            pass

    if raw_data and len(output) < 200:
        print("[FALLBACK] Stub detected — using raw tool output.")
        output = _format_tool_result(tool_used, raw_data)

    return {"output": output, "tool_used": tool_used, "data": raw_data}


# ── Quick local test ──────────────────────────────────────────────────────────
if __name__ == "__main__":
    profile = {"weight_goal": "lose", "targets": {"calories": 2200, "protein": 160}}
    tests = [
        "I ate onion soup for dinner",
        "I have tomato, lettuce, pesto, mozzarella, olive oil at home",
    ]
    for msg in tests:
        print(f"\n{'='*60}\nUSER: {msg}\n{'='*60}")
        r = run(msg, profile)
        print(f"\nTOOL USED : {r['tool_used']}")
        print(f"FINAL ANSWER:\n{r['output']}")
