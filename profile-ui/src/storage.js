import { DEV_TEST_USER_EMAIL, DEV_TEST_USER_ID } from './devTestUser.js'

const SESSION_KEY = 'foodAssistant_session'
const API_USERS = '/api/users'

async function fetchUsers() {
  const res = await fetch(API_USERS)
  if (!res.ok) throw new Error('Could not load users.json')
  const data = await res.json()
  return data.users ?? []
}

async function persistUsers(users) {
  const res = await fetch(API_USERS, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ users }),
  })
  if (!res.ok) throw new Error('Could not save users.json')
}

/** One-time: drop old localStorage profile list (session id kept in sessionStorage). */
export function clearLegacyLocalStorage() {
  try {
    localStorage.removeItem('foodAssistant_profiles')
  } catch {
    /* ignore */
  }
}

export async function getProfiles() {
  return fetchUsers()
}

export async function saveProfiles(users) {
  await persistUsers(users)
}

/** Dev shortcut: load test user from users.json without password. */
export async function getTestUser() {
  const profiles = await getProfiles()
  return (
    profiles.find((p) => p.id === DEV_TEST_USER_ID) ||
    profiles.find((p) => p.address.trim().toLowerCase() === DEV_TEST_USER_EMAIL) ||
    null
  )
}

export async function findProfile(address, password) {
  const norm = address.trim().toLowerCase()
  const profiles = await getProfiles()
  return profiles.find(
    (p) => p.address.trim().toLowerCase() === norm && p.password === password,
  )
}

export async function saveProfile(profile) {
  const profiles = (await getProfiles()).filter(
    (p) => p.address.trim().toLowerCase() !== profile.address.trim().toLowerCase(),
  )
  profiles.push(profile)
  await saveProfiles(profiles)
}

export async function updateProfile(profile) {
  await saveProfile(profile)
}

export function setSession(profileId) {
  sessionStorage.setItem(SESSION_KEY, profileId)
}

export async function getSessionProfile() {
  const id = sessionStorage.getItem(SESSION_KEY)
  if (!id) return null
  const profiles = await getProfiles()
  return profiles.find((p) => p.id === id) || null
}

export function clearSession() {
  sessionStorage.removeItem(SESSION_KEY)
}

export function createEmptyProfile(draft) {
  return {
    id: crypto.randomUUID(),
    name: draft.name?.trim() || '',
    familyName: draft.familyName?.trim() || '',
    address: draft.address?.trim().toLowerCase() || '',
    country: draft.country?.trim() || '',
    password: draft.password || '',
    age:    Number(draft.age)    || 0,
    weight: draft.weight?.trim() || '',
    height: draft.height?.trim() || '',
    targets: {
      calories: Number(draft.targets?.calories) || 2000,
      protein: Number(draft.targets?.protein) || 120,
      carbs: Number(draft.targets?.carbs) || 250,
      fat: Number(draft.targets?.fat) || 65,
    },
    consumed: {
      calories: 0,
      protein: 0,
      carbs: 0,
      fat: 0,
    },
    meals: [],
    history: [],
    lastActiveDate: todayStr(),
    trainingPerWeek: Number(draft.trainingPerWeek) || 0,
    weightGoal: draft.weightGoal || 'maintain',
    sports: {
      running: !!draft.sports?.running,
      gym: !!draft.sports?.gym,
      swim: !!draft.sports?.swim,
      cycling: !!draft.sports?.cycling,
    },
    createdAt: new Date().toISOString(),
  }
}

/** Returns today's date as YYYY-MM-DD in local time. */
export function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/**
 * If the last active date is before today, archive consumed+meals into history
 * and reset daily counters. Returns the (possibly updated) profile.
 * Does NOT persist — caller must call updateProfile if changed.
 */
export function checkDailyReset(profile) {
  const today = todayStr()
  if ((profile.lastActiveDate || '') === today) return profile  // same day — nothing to do

  const history = [...(profile.history || [])]

  // Archive the previous day if anything was logged
  const prevDate = profile.lastActiveDate
  if (prevDate && (profile.consumed?.calories > 0 || (profile.meals?.length ?? 0) > 0)) {
    // Remove any existing entry for that date then push fresh one
    const filtered = history.filter((h) => h.date !== prevDate)
    filtered.push({
      date:     prevDate,
      consumed: { ...profile.consumed },
      meals:    [...(profile.meals || [])],
    })
    history.splice(0, history.length, ...filtered)
  }

  return {
    ...profile,
    consumed:        { calories: 0, protein: 0, carbs: 0, fat: 0 },
    meals:           [],
    lastActiveDate:  today,
    history,
  }
}
