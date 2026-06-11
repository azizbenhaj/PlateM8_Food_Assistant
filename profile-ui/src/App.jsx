import { useEffect, useState } from 'react'
import Layout from './components/Layout.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import LandingPage from './pages/LandingPage.jsx'
import SignInPage from './pages/SignInPage.jsx'
import SignUpStep1 from './pages/SignUpStep1.jsx'
import SignUpStep2 from './pages/SignUpStep2.jsx'
import {
  checkDailyReset,
  clearLegacyLocalStorage,
  clearSession,
  createEmptyProfile,
  findProfile,
  getSessionProfile,
  getTestUser,
  saveProfile,
  setSession,
  updateProfile,
} from './storage.js'
import './App.css'

const VIEWS = {
  LANDING: 'landing',
  SIGN_IN: 'signIn',
  SIGN_UP_1: 'signUp1',
  SIGN_UP_2: 'signUp2',
  DASHBOARD: 'dashboard',
}

export default function App() {
  const [view, setView] = useState(VIEWS.LANDING)
  const [signUpDraft, setSignUpDraft] = useState({})
  const [profile, setProfile] = useState(null)
  const [authError, setAuthError] = useState('')
  const [storageError, setStorageError] = useState('')
  const [booting, setBooting] = useState(true)

  useEffect(() => {
    clearLegacyLocalStorage()
    getSessionProfile()
      .then(async (p) => {
        if (p) {
          const reset = checkDailyReset(p)
          if (reset !== p) await updateProfile(reset)   // new day — persist immediately
          setProfile(reset)
          setView(VIEWS.DASHBOARD)
        }
      })
      .catch(() => {
        setStorageError('Could not load users.json. Restart npm run dev.')
      })
      .finally(() => setBooting(false))
  }, [])

  function goDashboard(p) {
    setProfile(p)
    setSession(p.id)
    setView(VIEWS.DASHBOARD)
    setAuthError('')
    setStorageError('')
  }

  async function handleSignIn(address, password) {
    try {
      const found = await findProfile(address, password)
      if (!found) {
        setAuthError('No profile found for this email and password. Sign up first.')
        return
      }
      goDashboard(found)
    } catch {
      setStorageError('Could not read users.json.')
    }
  }

  async function handleSignUpComplete(draft) {
    try {
      if (await findProfile(draft.address, draft.password)) {
        setAuthError('This email is already registered. Sign in instead.')
        setView(VIEWS.SIGN_IN)
        return
      }
      const newProfile = createEmptyProfile(draft)
      await saveProfile(newProfile)
      goDashboard(newProfile)
    } catch {
      setStorageError('Could not save to users.json.')
    }
  }

  async function handleSaveProfile(updated) {
    try {
      await updateProfile(updated)
      setProfile(updated)
      setStorageError('')
    } catch {
      setStorageError('Could not save to users.json.')
    }
  }

  async function handleDevLogin() {
    try {
      const testUser = await getTestUser()
      if (!testUser) {
        setStorageError('Test user not found in users.json.')
        return
      }
      goDashboard(testUser)
    } catch {
      setStorageError('Could not load test user from users.json.')
    }
  }

  function handleSignOut() {
    clearSession()
    setProfile(null)
    setSignUpDraft({})
    setView(VIEWS.LANDING)
  }

  if (booting) {
    return (
      <Layout>
        <p className="subtitle page-loading">Loading…</p>
      </Layout>
    )
  }

  if (view === VIEWS.DASHBOARD && profile) {
    return (
      <Layout>
        {storageError && <p className="error-banner">{storageError}</p>}
        <DashboardPage profile={profile} onSave={handleSaveProfile} onSignOut={handleSignOut} />
      </Layout>
    )
  }

  return (
    <Layout>
      {storageError && <p className="error-banner">{storageError}</p>}
      {view === VIEWS.LANDING && (
        <LandingPage
          onSignIn={() => {
            setAuthError('')
            setView(VIEWS.SIGN_IN)
          }}
          onSignUp={() => {
            setAuthError('')
            setSignUpDraft({})
            setView(VIEWS.SIGN_UP_1)
          }}
          onDevLogin={handleDevLogin}
        />
      )}

      {view === VIEWS.SIGN_IN && (
        <>
          {authError && <p className="error-banner">{authError}</p>}
          <SignInPage
            onBack={() => setView(VIEWS.LANDING)}
            onSuccess={handleSignIn}
            onUnknown={() => {
              setAuthError('')
              setView(VIEWS.SIGN_UP_1)
            }}
          />
        </>
      )}

      {view === VIEWS.SIGN_UP_1 && (
        <SignUpStep1
          draft={signUpDraft}
          onBack={() => setView(VIEWS.LANDING)}
          onNext={(data) => {
            setSignUpDraft(data)
            setView(VIEWS.SIGN_UP_2)
          }}
        />
      )}

      {view === VIEWS.SIGN_UP_2 && (
        <SignUpStep2
          draft={signUpDraft}
          onBack={() => setView(VIEWS.SIGN_UP_1)}
          onComplete={handleSignUpComplete}
        />
      )}
    </Layout>
  )
}
