/** Basic email check: local@domain.tld (must include @ and .) */
export function isValidEmail(value) {
  const email = value.trim()
  if (!email) return false
  const at = email.indexOf('@')
  if (at <= 0) return false
  const domain = email.slice(at + 1)
  const dot = domain.lastIndexOf('.')
  return dot > 0 && dot < domain.length - 1
}

export const EMAIL_INVALID_MESSAGE = 'Enter a valid email (e.g. name@example.com)'
