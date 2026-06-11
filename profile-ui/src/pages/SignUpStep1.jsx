import { useState } from 'react'
import { FieldIcon } from '../Graphics.jsx'
import CountrySelect from '../components/CountrySelect.jsx'
import { EMAIL_INVALID_MESSAGE, isValidEmail } from '../utils/email.js'

const EMPTY = {
  name: '',
  familyName: '',
  address: '',
  confirmAddress: '',
  password: '',
  confirmPassword: '',
  country: '',
}

const LABELS = {
  name: 'Name',
  familyName: 'Family name',
  address: 'Email',
  confirmAddress: 'Confirm email',
  password: 'Password',
  confirmPassword: 'Confirm password',
}

function SignUpField({ name, type = 'text', icon, form, errors, onChange, ...rest }) {
  return (
    <label className={`field ${errors[name] ? 'field--error' : ''}`}>
      <span className="field-label">
        {icon && <FieldIcon name={icon} />}
        {LABELS[name] || name}
      </span>
      <input name={name} type={type} value={form[name]} onChange={onChange} {...rest} />
      {errors[name] && <span className="error">{errors[name]}</span>}
    </label>
  )
}

export default function SignUpStep1({ draft, onBack, onNext }) {
  const [form, setForm] = useState({ ...EMPTY, ...draft })
  const [errors, setErrors] = useState({})

  function handleChange(e) {
    const { name, value } = e.target
    setForm((prev) => ({ ...prev, [name]: value }))
    setErrors((prev) => ({ ...prev, [name]: undefined }))
  }

  function validate() {
    const next = {}
    if (!form.name.trim()) next.name = 'Required'
    if (!form.familyName.trim()) next.familyName = 'Required'
    if (!form.address.trim()) next.address = 'Required'
    else if (!isValidEmail(form.address)) next.address = EMAIL_INVALID_MESSAGE
    if (!form.confirmAddress.trim()) next.confirmAddress = 'Required'
    else if (form.address.trim().toLowerCase() !== form.confirmAddress.trim().toLowerCase()) {
      next.confirmAddress = 'Emails do not match'
    }
    if (!form.password) next.password = 'Required'
    if (form.password !== form.confirmPassword) next.confirmPassword = 'Passwords must match'
    if (!form.country.trim()) next.country = 'Required'
    const exists = false // checked on final save
    if (exists) next.address = 'Email already registered'
    return next
  }

  function handleSubmit(e) {
    e.preventDefault()
    const next = validate()
    if (Object.keys(next).length) {
      setErrors(next)
      return
    }
    onNext(form)
  }

  return (
    <>
      <button type="button" className="link-back" onClick={onBack}>
        ← Back
      </button>

      <div className="stepper">
        <span className="stepper__dot stepper__dot--active">1</span>
        <span className="stepper__line" />
        <span className="stepper__dot">2</span>
      </div>

      <header className="card page-header">
        <h1>Sign up — step 1 of 2</h1>
        <p className="subtitle">Personal details and login credentials.</p>
      </header>

      <form className="card form" onSubmit={handleSubmit} noValidate>
        <div className="form-section form-section--green">
          <h2 className="section-title">
            <FieldIcon name="user" />
            About you
          </h2>
          <div className="row">
            <SignUpField name="name" icon="user" form={form} errors={errors} onChange={handleChange} autoComplete="given-name" />
            <SignUpField name="familyName" icon="user" form={form} errors={errors} onChange={handleChange} autoComplete="family-name" />
          </div>
        </div>

        <div className="form-section form-section--orange">
          <h2 className="section-title">
            <FieldIcon name="home" />
            Email & location
          </h2>
          <SignUpField name="address" type="email" icon="mail" form={form} errors={errors} onChange={handleChange} autoComplete="email" placeholder="you@example.com" />
          <SignUpField name="confirmAddress" type="email" icon="mail" form={form} errors={errors} onChange={handleChange} autoComplete="email" placeholder="you@example.com" />
          <CountrySelect
            value={form.country}
            onChange={(v) => {
              setForm((p) => ({ ...p, country: v }))
              setErrors((p) => ({ ...p, country: undefined }))
            }}
            error={errors.country}
          />
        </div>

        <div className="form-section form-section--purple">
          <h2 className="section-title">
            <FieldIcon name="lock" />
            Password
          </h2>
          <div className="row">
            <SignUpField name="password" type="password" icon="lock" form={form} errors={errors} onChange={handleChange} autoComplete="new-password" />
            <SignUpField name="confirmPassword" type="password" icon="lock" form={form} errors={errors} onChange={handleChange} autoComplete="new-password" />
          </div>
        </div>

        <div className="actions">
          <button type="submit" className="primary">
            Continue to step 2 →
          </button>
        </div>
      </form>
    </>
  )
}
