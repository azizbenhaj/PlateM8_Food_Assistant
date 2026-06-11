import { useMemo, useRef, useState } from 'react'

const BACKEND = 'http://localhost:8000'
const WELCOME = 'Hi! Tell me what you ate, or list ingredients you have at home.'

// ── Portion calculator ────────────────────────────────────────────────────────
// isUsda=true  → baseMacros are per 100 g; servingG is locked to 100.
//               portionG is how much the user actually ate (defaults to usda_serving_g).
// isUsda=false → baseMacros are per estimated serving; servingG is that estimate (editable).
function PortionBar({ baseMacros, servingG, portionG, onServingChange, onPortionChange, isUsda, usdaLabel }) {
  const ratio  = servingG > 0 ? portionG / servingG : 0
  const scaled = {
    calories: Math.round(baseMacros.calories * ratio),
    protein:  Math.round(baseMacros.protein  * ratio * 10) / 10,
    carbs:    Math.round(baseMacros.carbs    * ratio * 10) / 10,
    fat:      Math.round(baseMacros.fat      * ratio * 10) / 10,
  }

  return (
    <div className="portion-bar">
      <p className="portion-bar__title">Adjust portion</p>
      <div className="portion-bar__inputs">
        {isUsda ? (
          // USDA: reference is locked to 100 g (that's what the API provides)
          <span className="portion-bar__ref">per 100 g{usdaLabel ? ` · typical: ${usdaLabel}` : ''}</span>
        ) : (
          // Recipe DB: serving is an estimate, user can correct it
          <>
            <label className="portion-bar__field">
              <span>1 serving ≈</span>
              <input
                type="number" min="1" value={servingG}
                onChange={e => onServingChange(Math.max(1, Number(e.target.value) || 1))}
              />
              <span>g</span>
            </label>
            <span className="portion-bar__sep">·</span>
          </>
        )}
        <label className="portion-bar__field">
          <span>I ate</span>
          <input
            type="number" min="0" value={portionG}
            onChange={e => onPortionChange(Math.max(0, Number(e.target.value) || 0))}
          />
          <span>g</span>
        </label>
      </div>
      <div className="portion-bar__result">
        <span className="portion-bar__macro portion-bar__macro--kcal">
          {scaled.calories} kcal
        </span>
        <span className="portion-bar__macro">P {scaled.protein}g</span>
        <span className="portion-bar__macro">C {scaled.carbs}g</span>
        <span className="portion-bar__macro">F {scaled.fat}g</span>
      </div>
      {!isUsda && (
        <p className="portion-bar__hint">Serving weight is estimated — adjust if you know the actual weight.</p>
      )}
    </div>
  )
}

// ── Recipe list bubble ────────────────────────────────────────────────────────
function RecipeList({ recipes, pantry, selectedId, onSelect }) {
  const [openIdx, setOpenIdx] = useState(null)
  // detail cache: { [recipe_id]: { loading, data, error } }
  const [details, setDetails] = useState({})

  async function handleClick(recipe, i) {
    const isOpen = openIdx === i
    setOpenIdx(isOpen ? null : i)

    if (!isOpen) {
      onSelect(recipe)
      if (!details[recipe.recipe_id]) {
        setDetails(prev => ({ ...prev, [recipe.recipe_id]: { loading: true } }))
        try {
          const res  = await fetch(`${BACKEND}/api/recipe/${recipe.recipe_id}`)
          const data = await res.json()
          setDetails(prev => ({ ...prev, [recipe.recipe_id]: { loading: false, data } }))
        } catch {
          setDetails(prev => ({ ...prev, [recipe.recipe_id]: { loading: false, error: true } }))
        }
      }
    }
  }

  return (
    <div className="recipe-list-msg">
      <p className="recipe-list-intro">
        {recipes.length} recipes matching <strong>{pantry.join(', ')}</strong>.
        Click one to see full details and select it.
      </p>
      <ul className="recipe-list">
        {recipes.map((r, i) => {
          const isOpen     = openIdx === i
          const isSelected = selectedId === r.recipe_id
          const det        = details[r.recipe_id]

          return (
            <li
              key={r.recipe_id}
              className={[
                'recipe-item',
                isOpen     ? 'recipe-item--open'     : '',
                isSelected ? 'recipe-item--selected' : '',
              ].join(' ').trim()}
            >
              <button className="recipe-item__header" onClick={() => handleClick(r, i)}>
                <span className="recipe-item__rank">{i + 1}</span>
                <span className="recipe-item__title">{r.title}</span>
                {isSelected && <span className="recipe-item__check">✓</span>}
                <span className="recipe-item__chevron">{isOpen ? '▲' : '▼'}</span>
              </button>

              {isOpen && (
                <div className="recipe-item__detail">
                  {det?.loading && <p className="recipe-loading">Loading details…</p>}
                  {det?.error   && <p className="recipe-loading">Could not load details.</p>}

                  {det?.data && (
                    <>
                      <div className="recipe-macros">
                        <span><strong>{det.data.calories}</strong> kcal</span>
                        <span>P <strong>{det.data.protein_g}g</strong></span>
                        <span>C <strong>{det.data.carbs_g}g</strong></span>
                        <span>F <strong>{det.data.fat_g}g</strong></span>
                        <span>⏱ <strong>{det.data.minutes}</strong> min</span>
                      </div>

                      {r.missing?.length > 0 && (
                        <p className="recipe-missing">
                          <strong>Missing: </strong>{r.missing.join(', ')}
                        </p>
                      )}

                      <div className="recipe-section">
                        <p className="recipe-section__title">Ingredients</p>
                        <ul className="recipe-ingredients">
                          {det.data.ingredients.map((ing, j) => (
                            <li key={j}>{ing}</li>
                          ))}
                        </ul>
                      </div>

                      <div className="recipe-section">
                        <p className="recipe-section__title">Preparation</p>
                        <ol className="recipe-steps">
                          {det.data.steps.map((step, j) => (
                            <li key={j}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    </>
                  )}
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}

// ── Meal card bubble ──────────────────────────────────────────────────────────
function MealCard({ meal }) {
  const isUsda     = meal.source === 'USDA FDC'
  const perLabel   = isUsda ? 'per 100 g' : 'per serving'
  const servingRef = isUsda && meal.usda_serving_label
    ? `Typical serving: ${meal.usda_serving_g}g (${meal.usda_serving_label})`
    : null

  return (
    <div className="meal-card">
      <p className="meal-card__title">{meal.title}</p>
      <p className="meal-card__ref">{perLabel}</p>
      <div className="recipe-macros">
        <span><strong>{meal.calories}</strong> kcal</span>
        <span>P <strong>{meal.protein_g}g</strong></span>
        <span>C <strong>{meal.carbs_g}g</strong></span>
        <span>F <strong>{meal.fat_g}g</strong></span>
        {meal.minutes && <span>⏱ {meal.minutes} min</span>}
      </div>
      {servingRef    && <p className="meal-card__note">{servingRef}</p>}
      {meal.diet_fit && <p className="meal-card__feedback">{meal.diet_fit}</p>}
      {meal.note     && <p className="meal-card__note">{meal.note}</p>}
    </div>
  )
}

// ── Main chat page ────────────────────────────────────────────────────────────
export default function ChatRecipesPage({ profile, onBack, onSaveMeal }) {
  const [messages,       setMessages]       = useState([{ id: 'welcome', role: 'assistant', type: 'text', text: WELCOME }])
  const [input,          setInput]          = useState('')
  const [sending,        setSending]        = useState(false)
  const [error,          setError]          = useState('')
  const [chatDone,       setChatDone]       = useState(false)
  const [toolUsed,       setToolUsed]       = useState(null)
  const [lastData,       setLastData]       = useState(null)
  const [selectedRecipe, setSelectedRecipe] = useState(null)
  const [servingG,       setServingG]       = useState(200)   // reference: 1 serving = X g
  const [portionG,       setPortionG]       = useState(100)   // user's actual portion
  const listRef = useRef(null)

  // Base macros (per 1 serving) — derived from whichever tool responded
  const baseMacros = useMemo(() => {
    if (toolUsed === 'meal_lookup' && lastData) {
      return {
        calories: Number(lastData.calories  || 0),
        protein:  Number(lastData.protein_g || 0),
        carbs:    Number(lastData.carbs_g   || 0),
        fat:      Number(lastData.fat_g     || 0),
      }
    }
    if (toolUsed === 'pantry_match' && selectedRecipe) {
      return {
        calories: Number(selectedRecipe.calories  || 0),
        protein:  Number(selectedRecipe.protein_g || 0),
        carbs:    Number(selectedRecipe.carbs_g   || 0),
        fat:      Number(selectedRecipe.fat_g     || 0),
      }
    }
    return null
  }, [toolUsed, lastData, selectedRecipe])

  // Scaled macros for the current portion
  const scaledMacros = useMemo(() => {
    if (!baseMacros || servingG <= 0) return null
    const ratio = portionG / servingG
    return {
      calories: Math.round(baseMacros.calories * ratio),
      protein:  Math.round(baseMacros.protein  * ratio * 10) / 10,
      carbs:    Math.round(baseMacros.carbs    * ratio * 10) / 10,
      fat:      Math.round(baseMacros.fat      * ratio * 10) / 10,
    }
  }, [baseMacros, servingG, portionG])

  function scrollToBottom() {
    requestAnimationFrame(() => {
      if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
    })
  }

  function pushMsg(msg) {
    setMessages(prev => [...prev, { id: crypto.randomUUID(), ...msg }])
    scrollToBottom()
  }

  function handleRedo() {
    setMessages([{ id: 'welcome', role: 'assistant', type: 'text', text: WELCOME }])
    setChatDone(false)
    setToolUsed(null)
    setLastData(null)
    setSelectedRecipe(null)
    setServingG(200)
    setPortionG(100)
    setError('')
  }

  function handleSave() {
    if (!scaledMacros) return
    const title =
      toolUsed === 'meal_lookup'
        ? (lastData?.title || 'Meal')
        : (selectedRecipe?.title || 'Recipe')
    onSaveMeal({
      ...scaledMacros,
      title,
      portionG,
      servingG,
      source: toolUsed,
      savedAt: new Date().toISOString(),
    })
  }

  async function handleSend(e) {
    e.preventDefault()
    const text = input.trim()
    if (!text || sending) return

    pushMsg({ role: 'user', type: 'text', text })
    setInput('')
    setSending(true)
    setError('')
    scrollToBottom()

    try {
      const res = await fetch(`${BACKEND}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          profile: {
            weight_goal: profile.weightGoal || 'maintain',
            age:         Number(profile.age) || null,
            weight_kg:   parseFloat(profile.weight) || null,
            height_cm:   parseFloat(profile.height) || null,
            targets: {
              calories: Number(profile.targets?.calories) || 2000,
              protein:  Number(profile.targets?.protein)  || 120,
              carbs:    Number(profile.targets?.carbs)    || 250,
              fat:      Number(profile.targets?.fat)      || 65,
            },
          },
        }),
      })

      if (!res.ok) throw new Error(`Server error ${res.status}`)
      const data = await res.json()

      if (data.tool_used === 'pantry_match' && data.data?.matches?.length > 0) {
        pushMsg({ role: 'assistant', type: 'recipes', recipes: data.data.matches, pantry: data.data.pantry })
        setChatDone(true)
        setToolUsed('pantry_match')
        setLastData(data.data)
        // Recipe DB serving: calories÷2 heuristic, clamped
        // Will be recalculated when a recipe is selected (see baseMacros useMemo effect)
      } else if (data.tool_used === 'meal_lookup' && data.data) {
        const meal   = data.data
        const isUsda = meal.source === 'USDA FDC'
        if (isUsda) {
          // USDA macros are per 100 g; default "I ate" to the real serving size from USDA
          setServingG(100)
          setPortionG(meal.usda_serving_g || 100)
        } else {
          // Recipe DB: estimate serving from calories
          const est = Math.min(400, Math.max(80, Math.round((meal.calories || 200) / 2)))
          setServingG(est)
          setPortionG(est)
        }
        pushMsg({ role: 'assistant', type: 'meal', meal })
        setChatDone(true)
        setToolUsed('meal_lookup')
        setLastData(meal)
      } else {
        pushMsg({ role: 'assistant', type: 'text', text: data.reply })
        setChatDone(true)
        setToolUsed('none')
      }
    } catch {
      setError('Could not reach the backend. Is it running on port 8000?')
      pushMsg({ role: 'assistant', type: 'text', text: '⚠ Backend not reachable. Run: npm run start' })
    } finally {
      setSending(false)
    }
  }

  // Whether to show the portion bar + save button
  const showPortion = chatDone && (
    toolUsed === 'meal_lookup' ||
    (toolUsed === 'pantry_match' && selectedRecipe)
  )

  return (
    <div className="pipeline-screen">
      <button type="button" className="link-back" onClick={onBack}>← Back to profile</button>

      <header className="card page-header pipeline-screen__header">
        <h1>Chat & recipes</h1>
        <p className="subtitle">Personalized meal ideas for {profile.name}.</p>
      </header>

      {error && <p className="error-banner">{error}</p>}

      <div className="card chat-panel">
        <div className="chat-messages" ref={listRef}>
          {messages.map(m => {
            if (m.type === 'recipes') {
              return (
                <div key={m.id} className="chat-bubble chat-bubble--assistant chat-bubble--card">
                  <RecipeList
                    recipes={m.recipes}
                    pantry={m.pantry}
                    selectedId={selectedRecipe?.recipe_id}
                    onSelect={(recipe) => {
                      setSelectedRecipe(recipe)
                      // Recipe DB: estimate serving from calories
                      const est = Math.min(400, Math.max(80, Math.round((recipe.calories || 200) / 2)))
                      setServingG(est)
                      setPortionG(est)
                    }}
                  />
                </div>
              )
            }
            if (m.type === 'meal') {
              return (
                <div key={m.id} className="chat-bubble chat-bubble--assistant chat-bubble--card">
                  <MealCard meal={m.meal} />
                </div>
              )
            }
            return (
              <div key={m.id} className={`chat-bubble chat-bubble--${m.role}`}>
                {m.text}
              </div>
            )
          })}

          {sending && (
            <div className="chat-bubble chat-bubble--assistant chat-bubble--typing">
              Thinking…
            </div>
          )}
        </div>

        {/* Portion calculator — visible once a meal/recipe is ready */}
        {showPortion && baseMacros && (
          <PortionBar
            baseMacros={baseMacros}
            servingG={servingG}
            portionG={portionG}
            onServingChange={setServingG}
            onPortionChange={setPortionG}
            isUsda={toolUsed === 'meal_lookup' && lastData?.source === 'USDA FDC'}
            usdaLabel={lastData?.usda_serving_label}
          />
        )}

        {/* Action bar */}
        {chatDone && (
          <div className="chat-actions">
            <button type="button" className="secondary" onClick={handleRedo}>
              ↩ New question
            </button>

            {toolUsed === 'meal_lookup' && scaledMacros && (
              <button type="button" className="primary" onClick={handleSave}>
                Save {portionG}g to profile →
              </button>
            )}

            {toolUsed === 'pantry_match' && !selectedRecipe && (
              <span className="chat-actions__hint">← Select a recipe above to save it</span>
            )}

            {toolUsed === 'pantry_match' && selectedRecipe && scaledMacros && (
              <button type="button" className="primary" onClick={handleSave}>
                Save {portionG}g of "{selectedRecipe.title}" →
              </button>
            )}
          </div>
        )}

        {/* Compose — hidden once chat is done */}
        {!chatDone && (
          <form className="chat-compose" onSubmit={handleSend}>
            <input
              type="text"
              value={input}
              onChange={e => setInput(e.target.value)}
              placeholder="e.g. I ate pasta bolognese  /  I have eggs, spinach, feta"
              autoComplete="off"
            />
            <button type="submit" className="primary" disabled={!input.trim() || sending}>
              Send
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
