import { useEffect, useState } from 'react'
import { FieldIcon } from '../Graphics.jsx'
import { calculateIntakeTargets, WEIGHT_GOALS } from '../utils/intakeCalculator.js'

const WEIGHT_GOAL_OPTIONS = [
  { key: WEIGHT_GOALS.LOSE,     label: 'Lose weight',      emoji: '📉' },
  { key: WEIGHT_GOALS.MAINTAIN, label: 'Keep same weight', emoji: '⚖️' },
  { key: WEIGHT_GOALS.GAIN,     label: 'Gain weight',      emoji: '📈' },
]

const SPORTS = [
  { key: 'running',  label: 'Running',  emoji: '🏃' },
  { key: 'gym',      label: 'Gym',      emoji: '🏋️' },
  { key: 'swim',     label: 'Swim',     emoji: '🏊' },
  { key: 'cycling',  label: 'Cycling',  emoji: '🚴' },
]

// Sum of per-sport session counts
function totalSessions(sports) {
  return SPORTS.reduce((s, { key }) => s + (Number(sports[key]) || 0), 0)
}

// Stable key for useEffect dependency (sports object → sorted "k:v" string)
function sportsDepKey(sports) {
  return SPORTS.map(({ key }) => `${key}:${sports[key] || 0}`).join(',')
}

function NumberField({ name, label, unit, form, errors, onChange }) {
  return (
    <label className={`field ${errors[name] ? 'field--error' : ''}`}>
      <span className="field-label">
        {label} {unit && <span className="unit">({unit})</span>}
      </span>
      <input name={name} type="number" min="0" step="any" value={form[name]} onChange={onChange} />
      {errors[name] && <span className="error">{errors[name]}</span>}
    </label>
  )
}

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

export default function SignUpStep2({ draft, onBack, onComplete }) {
  const [form, setForm] = useState({
    age:        draft.age?.toString()               || '',
    weight:     draft.weight                        || '',
    height:     draft.height                        || '',
    // sports stored as per-sport session counts (numbers)
    sports:     draft.sports && typeof Object.values(draft.sports)[0] === 'number'
                  ? draft.sports
                  : { running: 0, gym: 0, swim: 0, cycling: 0 },
    weightGoal: draft.weightGoal || WEIGHT_GOALS.MAINTAIN,
    calories:   draft.targets?.calories?.toString() || '',
    protein:    draft.targets?.protein?.toString()  || '',
    carbs:      draft.targets?.carbs?.toString()    || '',
    fat:        draft.targets?.fat?.toString()      || '',
  })
  const [errors,        setErrors]        = useState({})
  const [intakesLocked, setIntakesLocked] = useState(false)
  const [estimateMeta,  setEstimateMeta]  = useState(null)

  function buildCalcArgs() {
    const boolSports = Object.fromEntries(SPORTS.map(({ key }) => [key, (form.sports[key] || 0) > 0]))
    return {
      weightKg:        form.weight,
      heightCm:        form.height,
      age:             form.age,
      sessionsPerWeek: totalSessions(form.sports),
      sports:          boolSports,
      weightGoal:      form.weightGoal,
    }
  }

  function applyEstimate(calc) {
    if (!calc) return
    setEstimateMeta({
      bmr:            calc.bmr,
      activityFactor: calc.activityFactor,
      tdee:           calc.tdee,
      goalLabel:      calc.goalLabel,
      calorieNote:    calc.calorieNote,
      proteinPerKg:   calc.proteinPerKg,
      fatPercent:     calc.fatPercent,
      age:            calc.age,
    })
    setForm((prev) => ({
      ...prev,
      calories: String(calc.calories),
      protein:  String(calc.protein),
      carbs:    String(calc.carbs),
      fat:      String(calc.fat),
    }))
  }

  useEffect(() => {
    if (intakesLocked) return
    const calc = calculateIntakeTargets(buildCalcArgs())
    if (calc) applyEstimate(calc)
    else setEstimateMeta(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.weight, form.height, form.age, form.weightGoal, sportsDepKey(form.sports), intakesLocked])

  function handleBodyChange(e) {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  function handleIntakeChange(e) {
    const { name, value } = e.target
    setIntakesLocked(true)
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  function setSport(key, sessions) {
    setForm((prev) => ({ ...prev, sports: { ...prev.sports, [key]: sessions } }))
  }

  function setWeightGoal(key) {
    setForm((prev) => ({ ...prev, weightGoal: key }))
  }

  function resetToRecommended() {
    setIntakesLocked(false)
    const calc = calculateIntakeTargets(buildCalcArgs())
    if (calc) applyEstimate(calc)
  }

  function validate() {
    const next = {}
    if (!form.age.trim() || Number(form.age) < 10 || Number(form.age) > 110) {
      next.age = 'Enter a valid age (10–110)'
    }
    if (!form.weight.trim()) next.weight = 'Required'
    if (!form.height.trim()) next.height = 'Required'
    ;['calories', 'protein', 'carbs', 'fat'].forEach((k) => {
      if (!form[k].trim() || Number(form[k]) < 0) next[k] = 'Enter a valid number'
    })
    if (!calculateIntakeTargets(buildCalcArgs())) {
      next.weight = next.weight || 'Enter weight and height to estimate intakes'
    }
    return next
  }

  function handleSubmit(e) {
    e.preventDefault()
    const next = validate()
    if (Object.keys(next).length) {
      setErrors(next)
      return
    }
    onComplete({
      ...draft,
      age:    Number(form.age),
      weight: form.weight,
      height: form.height,
      targets: {
        calories: form.calories,
        protein:  form.protein,
        carbs:    form.carbs,
        fat:      form.fat,
      },
      sports:          form.sports,
      trainingPerWeek: totalSessions(form.sports),
      weightGoal:      form.weightGoal,
    })
  }

  const canEstimate = Boolean(calculateIntakeTargets(buildCalcArgs()))
  const total = totalSessions(form.sports)

  return (
    <>
      <button type="button" className="link-back" onClick={onBack}>
        ← Step 1
      </button>

      <div className="stepper">
        <span className="stepper__dot stepper__dot--done">1</span>
        <span className="stepper__line stepper__line--active" />
        <span className="stepper__dot stepper__dot--active">2</span>
      </div>

      <header className="card page-header">
        <h1>Sign up — step 2 of 2</h1>
        <p className="subtitle">
          Tell us about your body and activity — we&apos;ll estimate daily intakes you can fine-tune.
        </p>
      </header>

      <form className="card form" onSubmit={handleSubmit} noValidate>

        {/* ── Body ──────────────────────────────────────────────────── */}
        <div className="form-section form-section--teal">
          <h2 className="section-title">
            <FieldIcon name="body" />
            Body
          </h2>
          <div className="row">
            <NumberField name="age"    label="Age"    unit="yrs" form={form} errors={errors} onChange={handleBodyChange} />
            <NumberField name="weight" label="Weight" unit="kg"  form={form} errors={errors} onChange={handleBodyChange} />
            <NumberField name="height" label="Height" unit="cm"  form={form} errors={errors} onChange={handleBodyChange} />
          </div>
        </div>

        {/* ── Activity ──────────────────────────────────────────────── */}
        <div className="form-section form-section--purple">
          <h2 className="section-title">Activity</h2>
          <p className="section-hint">
            Set sessions per week for each activity.&nbsp;
            Total: <strong>{total}</strong> session{total !== 1 ? 's' : ''}/week
          </p>
          <ul className="sport-freq-list">
            {SPORTS.map(({ key, label, emoji }) => {
              const count = form.sports[key] || 0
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
        </div>

        {/* ── Weight goal ───────────────────────────────────────────── */}
        <div className="form-section form-section--orange">
          <h2 className="section-title">Weight goal</h2>
          <p className="section-hint">We adjust recommended calories and macros based on your goal.</p>
          <div className="goal-grid" role="group" aria-label="Weight goal">
            {WEIGHT_GOAL_OPTIONS.map(({ key, label, emoji }) => (
              <button
                key={key}
                type="button"
                className={`goal-chip ${form.weightGoal === key ? 'goal-chip--on' : ''}`}
                onClick={() => setWeightGoal(key)}
                aria-pressed={form.weightGoal === key}
              >
                <span>{emoji}</span>
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* ── Daily intake targets ──────────────────────────────────── */}
        <div className="form-section form-section--green">
          <div className="intake-header">
            <h2 className="section-title">Daily intake targets</h2>
            {canEstimate && (
              <button type="button" className="text-link intake-reset" onClick={resetToRecommended}>
                Reset to recommended
              </button>
            )}
          </div>
          {estimateMeta && (
            <p className="section-hint intake-formula-hint">
              BMR {estimateMeta.bmr} kcal (age {estimateMeta.age ?? '—'}) × activity{' '}
              {estimateMeta.activityFactor.toFixed(2)} → maintenance {estimateMeta.tdee} kcal.
              Goal: <strong>{estimateMeta.goalLabel}</strong> ({estimateMeta.calorieNote}).
              Protein {estimateMeta.proteinPerKg} g/kg, fat ~{Math.round(estimateMeta.fatPercent * 100)}% of calories,
              carbs fill the rest.
              {intakesLocked &&
                ' You edited these values — change inputs above or use reset to recalculate.'}
            </p>
          )}
          {!canEstimate && (
            <p className="section-hint">Enter age, weight and height above to see recommended intakes.</p>
          )}
          <div className="row">
            <NumberField name="calories" label="Calories" unit="kcal" form={form} errors={errors} onChange={handleIntakeChange} />
            <NumberField name="protein"  label="Protein"  unit="g"    form={form} errors={errors} onChange={handleIntakeChange} />
          </div>
          <div className="row">
            <NumberField name="carbs" label="Carbs" unit="g" form={form} errors={errors} onChange={handleIntakeChange} />
            <NumberField name="fat"   label="Fat"   unit="g" form={form} errors={errors} onChange={handleIntakeChange} />
          </div>
        </div>

        <div className="actions">
          <button type="submit" className="primary">
            <span className="btn-icon">✓</span>
            Create profile &amp; go to dashboard
          </button>
        </div>
      </form>
    </>
  )
}
