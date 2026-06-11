import { useMemo, useRef, useState } from 'react'
import { calculateIntakeTargets, WEIGHT_GOALS } from '../utils/intakeCalculator.js'

const SPORTS = [
  { key: 'running',  label: 'Running',  emoji: '🏃' },
  { key: 'gym',      label: 'Gym',      emoji: '🏋️' },
  { key: 'swim',     label: 'Swim',     emoji: '🏊' },
  { key: 'cycling',  label: 'Cycling',  emoji: '🚴' },
]

const GOALS = [
  { key: 'lose',     label: 'Lose weight' },
  { key: 'maintain', label: 'Maintain'    },
  { key: 'gain',     label: 'Gain muscle' },
]

// Migrate old boolean sports format → per-sport session counts.
// Old: { running: true, gym: false, ... }  (+ trainingPerWeek total)
// New: { running: 3, gym: 0, ... }
function normalizeSports(raw, oldTotal) {
  const total     = Number(oldTotal) || 0
  const activeOld = SPORTS.filter(({ key }) => raw?.[key] === true)
  const perSport  = activeOld.length > 0 ? Math.max(1, Math.round(total / activeOld.length)) : 1

  return Object.fromEntries(
    SPORTS.map(({ key }) => {
      const v = raw?.[key]
      if (typeof v === 'number') return [key, v]          // already new format
      if (v === true)            return [key, perSport]   // migrate: spread old total evenly
      return [key, 0]
    }),
  )
}

// Total sessions/week across all sports
function totalSessions(sports) {
  return SPORTS.reduce((s, { key }) => s + (Number(sports[key]) || 0), 0)
}

// ── Small stepper ─────────────────────────────────────────────────────────────
function Stepper({ value, onChange, max = 14 }) {
  return (
    <div className="stepper">
      <button
        type="button"
        className="stepper__btn"
        onClick={() => onChange(Math.max(0, value - 1))}
        disabled={value === 0}
        aria-label="decrease"
      >−</button>
      <span className="stepper__val">{value}</span>
      <button
        type="button"
        className="stepper__btn"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value === max}
        aria-label="increase"
      >+</button>
    </div>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function EditProfilePage({ profile, onSave, onBack }) {
  const photoInputRef = useRef(null)

  const [photo,       setPhoto]       = useState(profile.photoBase64 || null)
  const [name,        setName]        = useState(profile.name        || '')
  const [familyName,  setFamilyName]  = useState(profile.familyName  || '')
  const [age,         setAge]         = useState(String(profile.age  || ''))
  const [weight,      setWeight]      = useState(profile.weight      || '')
  const [height,      setHeight]      = useState(profile.height      || '')
  const [weightGoal,  setWeightGoal]  = useState(profile.weightGoal  || WEIGHT_GOALS.MAINTAIN)
  const [sports,      setSports]      = useState(
    () => normalizeSports(profile.sports, profile.trainingPerWeek)
  )
  const [targets,     setTargets]     = useState({ ...profile.targets })
  const [saved,       setSaved]       = useState(false)

  const suggested = useMemo(() => {
    // Sports stored as per-activity counts; convert to booleans for the multiplier
    const boolSports = Object.fromEntries(SPORTS.map(({ key }) => [key, (sports[key] || 0) > 0]))
    return calculateIntakeTargets({
      weightKg:        weight,
      heightCm:        height,
      age,
      sessionsPerWeek: totalSessions(sports),
      sports:          boolSports,
      weightGoal,
    })
  }, [weight, height, age, weightGoal, sports])

  const isUsingSuggested = suggested && (
    targets.calories === suggested.calories &&
    targets.protein  === suggested.protein  &&
    targets.fat      === suggested.fat      &&
    targets.carbs    === suggested.carbs
  )

  function setSport(key, sessions) {
    setSports((prev) => ({ ...prev, [key]: sessions }))
  }

  function handlePhotoClick()    { photoInputRef.current?.click() }
  function handlePhotoChange(e)  {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => setPhoto(ev.target.result)
    reader.readAsDataURL(file)
  }

  function handleTargetChange(key, value) {
    setTargets((prev) => ({ ...prev, [key]: Number(value) || 0 }))
  }

  function handleSave() {
    onSave({
      ...profile,
      name:            name.trim(),
      familyName:      familyName.trim(),
      age:             Number(age) || 0,
      weight,
      height,
      weightGoal,
      sports,
      trainingPerWeek: totalSessions(sports),
      targets,
      photoBase64:     photo,
    })
    setSaved(true)
    setTimeout(() => { setSaved(false); onBack() }, 900)
  }

  return (
    <div className="edit-profile-screen">
      <button type="button" className="link-back" onClick={onBack}>
        ← Back to dashboard
      </button>

      <header className="card page-header">
        <h1>Edit profile</h1>
        <p className="subtitle">Update your info, goals, and nutrition targets.</p>
      </header>

      {/* ── Photo ─────────────────────────────────────────────────────── */}
      <section className="card edit-section">
        <h2 className="section-title-plain">Profile photo</h2>
        <div className="avatar-upload" onClick={handlePhotoClick}>
          {photo
            ? <img src={photo} alt="Profile" className="avatar-upload__img" />
            : <span className="avatar-upload__placeholder">+<br/>Photo</span>
          }
          <span className="avatar-upload__overlay">Change</span>
        </div>
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          className="avatar-upload__input"
          onChange={handlePhotoChange}
        />
      </section>

      {/* ── Personal info ─────────────────────────────────────────────── */}
      <section className="card edit-section">
        <h2 className="section-title-plain">Personal info</h2>
        <div className="edit-grid">
          <label className="field">
            <span className="field-label">First name</span>
            <input value={name} onChange={e => setName(e.target.value)} />
          </label>
          <label className="field">
            <span className="field-label">Last name</span>
            <input value={familyName} onChange={e => setFamilyName(e.target.value)} />
          </label>
        </div>
      </section>

      {/* ── Body metrics ──────────────────────────────────────────────── */}
      <section className="card edit-section">
        <h2 className="section-title-plain">Body metrics</h2>
        <p className="section-hint">Used to calculate your suggested daily targets.</p>
        <div className="edit-grid">
          <label className="field">
            <span className="field-label">Age (yrs)</span>
            <input
              type="number" min="10" max="110"
              value={age}
              onChange={e => setAge(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Weight (kg)</span>
            <input
              type="number" min="30" max="300"
              value={weight}
              onChange={e => setWeight(e.target.value)}
            />
          </label>
          <label className="field">
            <span className="field-label">Height (cm)</span>
            <input
              type="number" min="100" max="250"
              value={height}
              onChange={e => setHeight(e.target.value)}
            />
          </label>
        </div>
      </section>

      {/* ── Goals & activity ──────────────────────────────────────────── */}
      <section className="card edit-section">
        <h2 className="section-title-plain">Goal &amp; activity</h2>

        <div className="goal-chips">
          {GOALS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              className={`goal-chip ${weightGoal === key ? 'goal-chip--on' : ''}`}
              onClick={() => setWeightGoal(key)}
            >
              {label}
            </button>
          ))}
        </div>

        <p className="section-hint" style={{ marginTop: '1rem' }}>
          Set how many sessions per week you do for each activity.
          Total: <strong>{totalSessions(sports)}</strong> session{totalSessions(sports) !== 1 ? 's' : ''}/week
        </p>

        <ul className="sport-freq-list">
          {SPORTS.map(({ key, label, emoji }) => {
            const count = sports[key] || 0
            return (
              <li key={key} className={`sport-freq-item ${count > 0 ? 'sport-freq-item--active' : ''}`}>
                <span className="sport-freq-item__label">
                  <span className="sport-freq-item__emoji">{emoji}</span>
                  {label}
                </span>
                <Stepper value={count} onChange={(v) => setSport(key, v)} />
              </li>
            )
          })}
        </ul>
      </section>

      {/* ── Nutrition targets ─────────────────────────────────────────── */}
      <section className="card edit-section">
        <h2 className="section-title-plain">Daily nutrition targets</h2>

        {suggested ? (
          <div className="targets-suggestion">
            <div className="targets-suggestion__row">
              <div className="targets-suggestion__values">
                <span><strong>{suggested.calories}</strong> kcal</span>
                <span>P <strong>{suggested.protein}g</strong></span>
                <span>C <strong>{suggested.carbs}g</strong></span>
                <span>F <strong>{suggested.fat}g</strong></span>
              </div>
              <button
                type="button"
                className={`secondary small ${isUsingSuggested ? 'targets-suggestion__applied' : ''}`}
                onClick={() => setTargets(suggested)}
                disabled={isUsingSuggested}
              >
                {isUsingSuggested ? 'Applied ✓' : 'Apply suggestion'}
              </button>
            </div>
            <p className="targets-suggestion__note">
              BMR {suggested.bmr} kcal (age {suggested.age}) × {suggested.activityFactor.toFixed(2)} activity
              → {suggested.tdee} kcal maintenance. Goal adjustment: {suggested.calorieNote}.
            </p>
          </div>
        ) : (
          <p className="section-hint" style={{ marginBottom: '0.75rem' }}>
            Enter weight and height above to get a personalised suggestion.
          </p>
        )}

        <p className="section-hint" style={{ marginBottom: '0.5rem' }}>
          You can always set custom values below:
        </p>
        <div className="targets-grid">
          {[
            { key: 'calories', label: 'Calories (kcal)' },
            { key: 'protein',  label: 'Protein (g)'     },
            { key: 'carbs',    label: 'Carbs (g)'       },
            { key: 'fat',      label: 'Fat (g)'         },
          ].map(({ key, label }) => (
            <label key={key} className="field">
              <span className="field-label">{label}</span>
              <input
                type="number"
                min="0"
                value={targets[key]}
                onChange={e => handleTargetChange(key, e.target.value)}
              />
            </label>
          ))}
        </div>
      </section>

      <div className="actions">
        <button type="button" className="primary" onClick={handleSave} disabled={saved}>
          {saved ? 'Saved ✓' : 'Save changes'}
        </button>
        <button type="button" className="secondary" onClick={onBack}>
          Cancel
        </button>
      </div>
    </div>
  )
}
