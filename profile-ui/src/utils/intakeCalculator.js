/**
 * Estimates daily macro targets from body metrics, activity, and weight goal.
 *
 * BMR: Mifflin–St Jeor (sex-neutral, actual age used when provided).
 * TDEE: BMR × activity factor.
 * Calories: TDEE adjusted for lose / maintain / gain.
 * Macros: protein (g/kg) + fat (% kcal) vary by goal; carbs fill remainder.
 */

const REFERENCE_AGE = 30

export const WEIGHT_GOALS = {
  LOSE: 'lose',
  MAINTAIN: 'maintain',
  GAIN: 'gain',
}

const GOAL_LABELS = {
  [WEIGHT_GOALS.LOSE]: 'Lose weight',
  [WEIGHT_GOALS.MAINTAIN]: 'Keep same weight',
  [WEIGHT_GOALS.GAIN]: 'Gain weight',
}

/** @param {number} weightKg @param {number} heightCm */
export function estimateBmr(weightKg, heightCm, age = REFERENCE_AGE) {
  return 10 * weightKg + 6.25 * heightCm - 5 * age - 78
}

/**
 * @param {number} sessionsPerWeek
 * @param {Record<string, boolean>} sports
 */
export function activityMultiplier(sessionsPerWeek, sports) {
  const sessions = Math.max(0, Number(sessionsPerWeek) || 0)
  let pal
  if (sessions <= 1) pal = 1.375
  else if (sessions <= 3) pal = 1.55
  else if (sessions <= 5) pal = 1.725
  else pal = 1.9

  const sportCount = Object.values(sports || {}).filter(Boolean).length
  pal += Math.min(sportCount * 0.05, 0.15)

  return Math.min(pal, 2.0)
}

function normalizeGoal(weightGoal) {
  const g = weightGoal || WEIGHT_GOALS.MAINTAIN
  if (g === WEIGHT_GOALS.LOSE || g === WEIGHT_GOALS.GAIN) return g
  return WEIGHT_GOALS.MAINTAIN
}

/** TDEE → goal-adjusted calories (with safe floor on deficit). */
function caloriesForGoal(tdee, bmr, weightGoal) {
  const goal = normalizeGoal(weightGoal)
  const roundedBmr = Math.round(bmr)

  if (goal === WEIGHT_GOALS.LOSE) {
    const deficit = Math.min(500, Math.max(300, Math.round(tdee * 0.15)))
    return Math.max(Math.round(tdee - deficit), Math.round(roundedBmr * 1.1))
  }

  if (goal === WEIGHT_GOALS.GAIN) {
    const surplus = Math.min(400, Math.max(250, Math.round(tdee * 0.1)))
    return Math.round(tdee + surplus)
  }

  return Math.round(tdee)
}

function macrosForGoal(weightKg, calories, weightGoal) {
  const goal = normalizeGoal(weightGoal)
  let proteinPerKg = 1.8
  let fatPercent = 0.25

  if (goal === WEIGHT_GOALS.LOSE) {
    proteinPerKg = 2.0
    fatPercent = 0.28
  } else if (goal === WEIGHT_GOALS.GAIN) {
    proteinPerKg = 2.0
    fatPercent = 0.22
  }

  const protein = Math.round(weightKg * proteinPerKg)
  const fat = Math.round((calories * fatPercent) / 9)
  const proteinKcal = protein * 4
  const fatKcal = fat * 9
  const carbs = Math.max(0, Math.round((calories - proteinKcal - fatKcal) / 4))

  return { protein, fat, carbs, proteinPerKg, fatPercent }
}

function calorieNote(tdee, calories, weightGoal) {
  const goal = normalizeGoal(weightGoal)
  const diff = calories - Math.round(tdee)
  if (goal === WEIGHT_GOALS.LOSE) return `${diff} kcal/day below maintenance (≈15% deficit)`
  if (goal === WEIGHT_GOALS.GAIN) return `+${diff} kcal/day above maintenance (≈10% surplus)`
  return 'matches maintenance (no surplus or deficit)'
}

/**
 * @returns {{
 *   calories: number,
 *   protein: number,
 *   carbs: number,
 *   fat: number,
 *   bmr: number,
 *   activityFactor: number,
 *   tdee: number,
 *   weightGoal: string,
 *   goalLabel: string,
 *   calorieNote: string,
 *   proteinPerKg: number,
 *   fatPercent: number,
 * } | null}
 */
export function calculateIntakeTargets({
  weightKg,
  heightCm,
  age,
  sessionsPerWeek,
  sports,
  weightGoal = WEIGHT_GOALS.MAINTAIN,
}) {
  const w = Number(weightKg)
  const h = Number(heightCm)
  if (!w || !h || w <= 0 || h <= 0) return null

  const resolvedAge = Number(age) > 0 ? Number(age) : REFERENCE_AGE
  const goal = normalizeGoal(weightGoal)
  const bmr = estimateBmr(w, h, resolvedAge)
  const activityFactor = activityMultiplier(sessionsPerWeek, sports)
  const tdee = bmr * activityFactor
  const calories = caloriesForGoal(tdee, bmr, goal)
  const { protein, fat, carbs, proteinPerKg, fatPercent } = macrosForGoal(w, calories, goal)

  return {
    calories,
    protein,
    carbs,
    fat,
    bmr: Math.round(bmr),
    activityFactor,
    tdee: Math.round(tdee),
    weightGoal: goal,
    goalLabel: GOAL_LABELS[goal],
    calorieNote: calorieNote(tdee, calories, goal),
    proteinPerKg,
    fatPercent,
    age: resolvedAge,
  }
}
