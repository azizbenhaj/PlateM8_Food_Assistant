import { useState } from 'react'
import { FieldIcon } from '../Graphics.jsx'
import { EMAIL_INVALID_MESSAGE, isValidEmail } from '../utils/email.js'

export default function SignInPage({ onBack, onSuccess, onUnknown }) {
  const [address, setAddress] = useState('')
  const [password, setPassword] = useState('')
  const [message, setMessage] = useState('')

  function handleSubmit(e) {
    e.preventDefault()
    if (!address.trim() || !password) {
      setMessage('Please fill in email and password.')
      return
    }
    if (!isValidEmail(address)) {
      setMessage(EMAIL_INVALID_MESSAGE)
      return
    }

    setMessage('')
    onSuccess(address.trim(), password)
  }

  return (
    <>
      <button type="button" className="link-back" onClick={onBack}>
        ← Back
      </button>

      <header className="card page-header">
        <h1>Sign in</h1>
        <p className="subtitle">Use the email and password from your profile.</p>
      </header>

      <form className="card form" onSubmit={handleSubmit} noValidate>
        <div className="form-section form-section--orange">
          <label className="field">
            <span className="field-label">
              <FieldIcon name="mail" />
              Email
            </span>
            <input
              type="email"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
            />
          </label>
          <label className="field">
            <span className="field-label">
              <FieldIcon name="lock" />
              Password
            </span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
            />
          </label>
        </div>

        {message && <p className="error-banner">{message}</p>}

        <div className="actions">
          <button type="submit" className="primary">
            Sign in
          </button>
        </div>
      </form>

      <p className="fine-print">
        No account?{' '}
        <button type="button" className="text-link" onClick={onUnknown}>
          Sign up instead
        </button>
      </p>
    </>
  )
}
