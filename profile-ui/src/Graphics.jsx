export function BackgroundDecor() {
  return (
    <div className="bg-decor" aria-hidden="true">
      <div className="blob blob-1" />
      <div className="blob blob-2" />
      <div className="blob blob-3" />
      <svg className="float-icon float-1" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="32" r="28" fill="#22c55e" opacity="0.2" />
        <path d="M20 38c4-10 20-10 24 0" stroke="#16a34a" strokeWidth="3" strokeLinecap="round" />
        <path d="M26 28c2-4 10-4 12 0" stroke="#15803d" strokeWidth="2" strokeLinecap="round" />
      </svg>
      <svg className="float-icon float-2" viewBox="0 0 64 64" fill="none">
        <rect x="14" y="18" width="36" height="28" rx="8" fill="#f97316" opacity="0.25" />
        <path d="M22 30h20M22 36h14" stroke="#ea580c" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
      <svg className="float-icon float-3" viewBox="0 0 64 64" fill="none">
        <circle cx="32" cy="34" r="14" fill="#06b6d4" opacity="0.2" />
        <path d="M24 34h16M32 26v16" stroke="#0891b2" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    </div>
  )
}

export function LogoMark() {
  return (
    <div className="logo-mark">
      <svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
        <circle cx="24" cy="24" r="22" fill="url(#logoGrad)" />
        <path
          d="M14 28c3-8 17-8 20 0"
          stroke="#fff"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <ellipse cx="24" cy="22" rx="8" ry="5" fill="#fff" opacity="0.9" />
        <path d="M18 14l3 4M30 14l-3 4" stroke="#fef3c7" strokeWidth="2" strokeLinecap="round" />
        <defs>
          <linearGradient id="logoGrad" x1="8" y1="8" x2="40" y2="40">
            <stop stopColor="#22c55e" />
            <stop offset="1" stopColor="#14b8a6" />
          </linearGradient>
        </defs>
      </svg>
    </div>
  )
}

export function SuccessGraphic() {
  return (
    <div className="success-graphic" aria-hidden="true">
      <svg viewBox="0 0 80 80" fill="none">
        <circle cx="40" cy="40" r="36" fill="#dcfce7" />
        <circle cx="40" cy="40" r="36" stroke="#22c55e" strokeWidth="3" opacity="0.5" />
        <path
          d="M26 42l8 8 20-22"
          stroke="#16a34a"
          strokeWidth="4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

const icons = {
  user: (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10 10a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7ZM3 17a7 7 0 0 1 14 0H3Z" />
    </svg>
  ),
  home: (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M10 3 3 9v8h5v-5h4v5h5V9l-7-6Z" />
    </svg>
  ),
  mail: (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M3 5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5Zm2 .5 5 3.5 5-3.5V15H5V5.5Z" />
    </svg>
  ),
  lock: (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M5 9V7a5 5 0 0 1 10 0v2h1a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2h1Zm2 0h6V7a3 3 0 0 0-6 0v2Z" />
    </svg>
  ),
  body: (
    <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
      <path d="M4 4h12v12H4V4Zm2 2v2h8V6H6Zm0 4v4h3v-2h2v2h3v-4H6Z" />
    </svg>
  ),
}

export function FieldIcon({ name }) {
  return <span className="field-icon">{icons[name]}</span>
}
