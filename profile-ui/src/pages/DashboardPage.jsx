import { useState } from 'react'
import { todayStr } from '../storage.js'
import MacroRings from '../components/MacroRings.jsx'
import ChatRecipesPage from './ChatRecipesPage.jsx'
import EditProfilePage from './EditProfilePage.jsx'
import MealAnalysisPage from './MealAnalysisPage.jsx'

const DASHBOARD_SCREENS = {
  PROFILE: 'profile',
  CHAT:    'chat',
  MEAL:    'meal',
  EDIT:    'edit',
}

export default function DashboardPage({ profile, onSave, onSignOut }) {
  const [screen, setScreen] = useState(DASHBOARD_SCREENS.PROFILE)

  if (screen === DASHBOARD_SCREENS.EDIT) {
    return (
      <EditProfilePage
        profile={profile}
        onSave={(updated) => { onSave(updated); setScreen(DASHBOARD_SCREENS.PROFILE) }}
        onBack={() => setScreen(DASHBOARD_SCREENS.PROFILE)}
      />
    )
  }

  if (screen === DASHBOARD_SCREENS.CHAT) {
    return (
      <ChatRecipesPage
        profile={profile}
        onBack={() => setScreen(DASHBOARD_SCREENS.PROFILE)}
        onSaveMeal={(meal) => {
          const newMeal = { id: crypto.randomUUID(), ...meal }
          const updated = {
            ...profile,
            consumed: {
              calories: Math.round((profile.consumed?.calories || 0) + meal.calories),
              protein:  Math.round((profile.consumed?.protein  || 0) + meal.protein),
              carbs:    Math.round((profile.consumed?.carbs    || 0) + meal.carbs),
              fat:      Math.round((profile.consumed?.fat      || 0) + meal.fat),
            },
            meals: [...(profile.meals || []), newMeal],
          }
          onSave(updated)
          setScreen(DASHBOARD_SCREENS.PROFILE)
          fetch('http://localhost:8000/api/notify-meal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ profile: updated, meal: newMeal }),
          }).catch(() => {})
        }}
      />
    )
  }

  if (screen === DASHBOARD_SCREENS.MEAL) {
    return (
      <MealAnalysisPage
        profile={profile}
        onBack={() => setScreen(DASHBOARD_SCREENS.PROFILE)}
        onSaveMeal={(meal) => {
          const newMeal = { id: crypto.randomUUID(), ...meal }
          const updated = {
            ...profile,
            consumed: {
              calories: Math.round((profile.consumed?.calories || 0) + meal.calories),
              protein:  Math.round((profile.consumed?.protein  || 0) + meal.protein),
              carbs:    Math.round((profile.consumed?.carbs    || 0) + meal.carbs),
              fat:      Math.round((profile.consumed?.fat      || 0) + meal.fat),
            },
            meals: [...(profile.meals || []), newMeal],
          }
          onSave(updated)
          setScreen(DASHBOARD_SCREENS.PROFILE)
          fetch('http://localhost:8000/api/notify-meal', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ profile: updated, meal: newMeal }),
          }).catch(() => {})
        }}
      />
    )
  }

  const targets = profile.targets

  function handleDeleteMeal(mealId) {
    const meal = (profile.meals || []).find((m) => m.id === mealId)
    if (!meal) return
    const updated = {
      ...profile,
      meals: profile.meals.filter((m) => m.id !== mealId),
      consumed: {
        calories: Math.max(0, Math.round((profile.consumed?.calories || 0) - meal.calories)),
        protein:  Math.max(0, Math.round(((profile.consumed?.protein  || 0) - meal.protein) * 10) / 10),
        carbs:    Math.max(0, Math.round(((profile.consumed?.carbs    || 0) - meal.carbs)   * 10) / 10),
        fat:      Math.max(0, Math.round(((profile.consumed?.fat      || 0) - meal.fat)     * 10) / 10),
      },
    }
    onSave(updated)
  }

  return (
    <>
      <header className="card dashboard-header">
        <div className="dashboard-header__info">
          {profile.photoBase64 && (
            <img
              src={profile.photoBase64}
              alt="Profile"
              className="dashboard-header__avatar"
            />
          )}
          <div>
            <span className="badge">Welcome back</span>
            <h1>{profile.name} {profile.familyName}</h1>
            <p className="subtitle">{profile.country} · {profile.address}</p>
          </div>
        </div>
        <div className="dashboard-header__actions">
          <button
            type="button"
            className="secondary small"
            onClick={() => setScreen(DASHBOARD_SCREENS.EDIT)}
          >
            Edit profile
          </button>
          <button type="button" className="secondary small" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </header>

      <section className="card">
        <h2 className="section-title-plain">Today&apos;s intake</h2>
        <p className="section-hint">Rings fill as you log meals via Chat &amp; recipes.</p>
        <MacroRings consumed={profile.consumed} targets={targets} />
      </section>

      {(profile.meals?.length > 0) && (
        <section className="card">
          <h2 className="section-title-plain">Logged meals</h2>
          <ul className="meal-log">
            {[...(profile.meals)].reverse().map((m) => (
              <li key={m.id} className="meal-log__item">
                <span className="meal-log__title">{m.title}</span>
                <span className="meal-log__portion">{m.portionG}g</span>
                <span className="meal-log__macros">
                  {m.calories} kcal · P {m.protein}g · C {m.carbs}g · F {m.fat}g
                </span>
                <span className="meal-log__time">
                  {new Date(m.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <button
                  type="button"
                  className="meal-log__delete"
                  onClick={() => handleDeleteMeal(m.id)}
                  title="Remove meal"
                >
                  ✕
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card pipeline-hub">
        <h2 className="section-title-plain">Food assistant</h2>
        <p className="section-hint">Pick a pipeline — demo UI until backend is connected.</p>
        <div className="pipeline-cards">
          <button
            type="button"
            className="pipeline-card pipeline-card--chat"
            onClick={() => setScreen(DASHBOARD_SCREENS.CHAT)}
          >
            <span className="pipeline-card__icon">💬</span>
            <span className="pipeline-card__title">Chat & recipes</span>
            <span className="pipeline-card__desc">Ask for meals, macros, and ingredient ideas</span>
          </button>
          <button
            type="button"
            className="pipeline-card pipeline-card--meal"
            onClick={() => setScreen(DASHBOARD_SCREENS.MEAL)}
          >
            <span className="pipeline-card__icon">📷</span>
            <span className="pipeline-card__title">Analyze my meal</span>
            <span className="pipeline-card__desc">Upload or take a photo for nutrition insights</span>
          </button>
        </div>
      </section>

      <section className="card">
        <h2 className="section-title-plain">Monthly intake</h2>
        <p className="section-hint">Daily calories and macros — click a day to see its meals.</p>
        <IntakeCalendar profile={profile} targets={targets} />
      </section>
    </>
  )
}

// ── Intake calendar ────────────────────────────────────────────────────────────
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function IntakeCalendar({ profile, targets }) {
  const today = todayStr()
  const [viewDate,    setViewDate]    = useState(new Date())
  const [selectedDay, setSelectedDay] = useState(null)

  // Build lookup: date → { consumed, meals }
  // History has past days; today is live from profile
  const dayMap = {}
  for (const h of (profile.history || [])) {
    dayMap[h.date] = h
  }
  // Always overlay today with live data
  if (profile.consumed?.calories > 0 || profile.meals?.length > 0) {
    dayMap[today] = { date: today, consumed: profile.consumed, meals: profile.meals || [] }
  }

  const year  = viewDate.getFullYear()
  const month = viewDate.getMonth()
  const firstDay = new Date(year, month, 1)
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const startDow = firstDay.getDay()   // 0 = Sun

  const cells = []
  for (let i = 0; i < startDow; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    cells.push({ d, dateStr, entry: dayMap[dateStr] || null })
  }

  const calTarget = targets?.calories || 2000

  function fillClass(entry) {
    if (!entry) return ''
    const pct = entry.consumed.calories / calTarget
    if (pct === 0) return ''
    if (pct < 0.5)  return 'cal-cell--low'
    if (pct < 0.9)  return 'cal-cell--mid'
    if (pct <= 1.1) return 'cal-cell--good'
    return 'cal-cell--over'
  }

  const monthLabel = firstDay.toLocaleString('default', { month: 'long', year: 'numeric' })
  const detailEntry = selectedDay ? dayMap[selectedDay] : null

  return (
    <div className="intake-calendar">
      {/* Month nav */}
      <div className="cal-nav">
        <button type="button" onClick={() => setViewDate(new Date(year, month - 1, 1))}>‹</button>
        <span className="cal-nav__label">{monthLabel}</span>
        <button type="button" onClick={() => setViewDate(new Date(year, month + 1, 1))}>›</button>
      </div>

      {/* Day-of-week headers */}
      <div className="cal-grid">
        {DOW.map((d) => <div key={d} className="cal-dow">{d}</div>)}

        {cells.map((cell, i) => {
          if (!cell) return <div key={`e${i}`} className="cal-cell cal-cell--empty" />
          const { d, dateStr, entry } = cell
          const isToday = dateStr === today
          const isSelected = selectedDay === dateStr
          return (
            <div
              key={dateStr}
              className={[
                'cal-cell',
                fillClass(entry),
                isToday    ? 'cal-cell--today'    : '',
                isSelected ? 'cal-cell--selected' : '',
                entry      ? 'cal-cell--clickable': '',
              ].join(' ').trim()}
              onClick={() => entry && setSelectedDay(isSelected ? null : dateStr)}
            >
              <span className="cal-cell__day">{d}</span>
              {entry && (
                <span className="cal-cell__kcal">{entry.consumed.calories}<br/>kcal</span>
              )}
            </div>
          )
        })}
      </div>

      {/* Legend */}
      <div className="cal-legend">
        <span className="cal-legend__dot cal-cell--low" />  &lt;50%
        <span className="cal-legend__dot cal-cell--mid" />  50–90%
        <span className="cal-legend__dot cal-cell--good" /> 90–110%
        <span className="cal-legend__dot cal-cell--over" /> &gt;110%
        <span style={{ color: '#94a3b8', fontSize: '0.78rem' }}>of daily calorie target</span>
      </div>

      {/* Day detail panel */}
      {detailEntry && (
        <div className="cal-detail">
          <div className="cal-detail__header">
            <strong>
              {new Date(selectedDay + 'T12:00:00').toLocaleDateString('default', {
                weekday: 'long', day: 'numeric', month: 'long',
              })}
            </strong>
            <button type="button" className="cal-detail__close" onClick={() => setSelectedDay(null)}>✕</button>
          </div>

          <div className="recipe-macros" style={{ marginBottom: '0.5rem' }}>
            <span><strong>{detailEntry.consumed.calories}</strong> kcal</span>
            <span>P <strong>{detailEntry.consumed.protein}g</strong></span>
            <span>C <strong>{detailEntry.consumed.carbs}g</strong></span>
            <span>F <strong>{detailEntry.consumed.fat}g</strong></span>
          </div>

          {detailEntry.meals?.length > 0 ? (
            <ul className="cal-meals">
              {detailEntry.meals.map((m) => (
                <li key={m.id || m.savedAt} className="cal-meal">
                  <span className="cal-meal__title">{m.title}</span>
                  <span className="cal-meal__portion">{m.portionG}g</span>
                  <span className="cal-meal__kcal">{m.calories} kcal</span>
                  <span className="cal-meal__time">
                    {new Date(m.savedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="section-hint" style={{ margin: 0 }}>No individual meals logged.</p>
          )}
        </div>
      )}
    </div>
  )
}
