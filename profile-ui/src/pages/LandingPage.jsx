import { LogoMark } from '../Graphics.jsx'

export default function LandingPage({ onSignIn, onSignUp, onDevLogin }) {
  return (
    <>
      <header className="hero card landing-hero">
        <LogoMark />
        <div className="hero-text">
          <span className="badge">Food Assistant</span>
          <h1>Your smart nutrition companion</h1>
          <p className="subtitle">
            One platform for personalized food recommendations, meal photo analysis, and
            daily macro tracking.
          </p>
        </div>
      </header>

      <section className="card platform-desc">
        <h2>What you can do</h2>
        <ul className="feature-list">
          <li>
            <span className="feature-icon feature-icon--chat">💬</span>
            <div>
              <strong>Chat & recipes</strong>
              <p>Ask for meals by cuisine, calories, or ingredients you have at home.</p>
            </div>
          </li>
          <li>
            <span className="feature-icon feature-icon--photo">📷</span>
            <div>
              <strong>Analyze my meal</strong>
              <p>Upload a photo for nutrition breakdown and health insights.</p>
            </div>
          </li>
          <li>
            <span className="feature-icon feature-icon--rings">◎</span>
            <div>
              <strong>Daily intake rings</strong>
              <p>Track calories, protein, carbs, and fat against your personal goals.</p>
            </div>
          </li>
        </ul>
      </section>

      <section className="card auth-choice">
        <h2>Get started</h2>
        <p className="auth-choice__lead">Already have a profile? Sign in. New here? Create one in two quick steps.</p>
        <div className="auth-buttons">
          <button type="button" className="primary" onClick={onSignIn}>
            Sign in
          </button>
          <button type="button" className="secondary accent" onClick={onSignUp}>
            Sign up
          </button>
        </div>
        {onDevLogin && (
          <button type="button" className="dev-login" onClick={onDevLogin}>
            Dev: open test user (test@test.test)
          </button>
        )}
      </section>
    </>
  )
}
