const RINGS = [
  { key: 'calories', label: 'Calories', unit: ' kcal', color: '#f97316' },
  { key: 'protein', label: 'Protein', unit: 'g', color: '#22c55e' },
  { key: 'carbs', label: 'Carbs', unit: 'g', color: '#3b82f6' },
  { key: 'fat', label: 'Fat', unit: 'g', color: '#a855f7' },
]

const OVERFLOW_COLOR = '#ef4444'

export default function MacroRings({ consumed, targets }) {
  return (
    <div className="macro-rings">
      {RINGS.map(({ key, label, unit, color }) => {
        const current  = Number(consumed?.[key]) || 0
        const max      = Number(targets?.[key])  || 1
        const rawPct   = (current / max) * 100
        const pct      = Math.min(100, rawPct)          // first ring, capped at 100
        const overflow = Math.max(0, rawPct - 100)      // excess beyond 100 %
        const isOver   = overflow > 0

        const r = 52
        const circ = 2 * Math.PI * r

        const mainOffset     = circ - (pct / 100) * circ
        const overflowOffset = circ - (Math.min(overflow, 100) / 100) * circ

        return (
          <div key={key} className="macro-ring">
            <svg viewBox="0 0 120 120" aria-hidden="true">
              {/* Track */}
              <circle cx="60" cy="60" r={r} className="ring-bg" />

              {/* Main fill (0 → 100 %) */}
              <circle
                cx="60" cy="60" r={r}
                className="ring-fg"
                style={{ stroke: color }}
                strokeDasharray={circ}
                strokeDashoffset={mainOffset}
              />

              {/* Overflow ring — second loop in red */}
              {isOver && (
                <circle
                  cx="60" cy="60" r={r}
                  className="ring-fg ring-overflow"
                  style={{ stroke: OVERFLOW_COLOR }}
                  strokeDasharray={circ}
                  strokeDashoffset={overflowOffset}
                />
              )}
            </svg>

            <div className="macro-ring__center">
              <strong style={isOver ? { color: OVERFLOW_COLOR } : undefined}>
                {current}
              </strong>
              <span>/ {max}{unit}</span>
              <em style={isOver ? { color: OVERFLOW_COLOR, fontWeight: 700 } : undefined}>
                {Math.round(rawPct)}%
              </em>
            </div>

            <p className="macro-ring__label">{label}</p>
          </div>
        )
      })}
    </div>
  )
}
