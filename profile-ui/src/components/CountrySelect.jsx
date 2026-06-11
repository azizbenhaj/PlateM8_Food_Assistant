import { COUNTRY_NAMES } from '../countries.js'

export default function CountrySelect({ value, onChange, error, id = 'country' }) {
  const listId = `${id}-list`

  return (
    <label className={`field ${error ? 'field--error' : ''}`}>
      <span className="field-label">Country</span>
      <input
        id={id}
        name="country"
        list={listId}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type or pick a country…"
        autoComplete="country-name"
      />
      <datalist id={listId}>
        {COUNTRY_NAMES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <span className="hint">Start typing — suggestions from {COUNTRY_NAMES.length} countries</span>
      {error && <span className="error">{error}</span>}
    </label>
  )
}
