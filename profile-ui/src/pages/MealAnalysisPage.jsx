import { useEffect, useMemo, useRef, useState } from 'react'

const BACKEND = 'http://localhost:8000'

// ── Image helpers ─────────────────────────────────────────────────────────────

function stopStream(stream) {
  stream?.getTracks().forEach((t) => t.stop())
}

function compressToBase64(blob, maxPx = 1024, quality = 0.85) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(blob)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let { width, height } = img
      if (width > maxPx || height > maxPx) {
        const scale = maxPx / Math.max(width, height)
        width  = Math.round(width  * scale)
        height = Math.round(height * scale)
      }
      const canvas = document.createElement('canvas')
      canvas.width  = width
      canvas.height = height
      canvas.getContext('2d').drawImage(img, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', quality).split(',')[1])
    }
    img.onerror = reject
    img.src = url
  })
}

// ── Scale a per-100g macro object to actual grams ─────────────────────────────
function scale(per100g, grams) {
  const r = grams / 100
  return {
    calories: Math.round(per100g.calories  * r * 10) / 10,
    protein:  Math.round(per100g.protein_g * r * 10) / 10,
    fat:      Math.round(per100g.fat_g     * r * 10) / 10,
    carbs:    Math.round(per100g.carbs_g   * r * 10) / 10,
  }
}

// ── Step 7 — assessment ───────────────────────────────────────────────────────
function assess(totals, targets) {
  const mealTarget = (targets?.calories || 2000) / 3
  const ratio      = totals.calories / mealTarget

  const macroAdvice = []
  const pTarget = (targets?.protein || 120) / 3
  const cTarget = (targets?.carbs   || 250) / 3
  const fTarget = (targets?.fat     || 65)  / 3

  if (totals.protein < pTarget * 0.6)  macroAdvice.push('Low protein — add a lean source.')
  if (totals.protein > pTarget * 1.5)  macroAdvice.push('High protein — great for muscle.')
  if (totals.carbs   > cTarget * 1.5)  macroAdvice.push('High carbs — consider a smaller portion.')
  if (totals.fat     > fTarget * 1.5)  macroAdvice.push('High fat — watch if you are cutting.')

  if (ratio < 0.5)  return { label: 'Light meal',  cls: 'assess--light',    advice: 'Consider adding a protein or healthy side.', macroAdvice }
  if (ratio < 0.9)  return { label: 'On target',   cls: 'assess--good',     advice: 'Well-balanced for a single meal.',           macroAdvice }
  if (ratio < 1.25) return { label: 'Moderate',    cls: 'assess--moderate', advice: 'Slightly above your meal target — fine occasionally.', macroAdvice }
  return              { label: 'Heavy meal',  cls: 'assess--heavy',    advice: 'Consider a smaller portion or splitting across meals.', macroAdvice }
}

// ── Skeleton loader ───────────────────────────────────────────────────────────
function AnalyzingSkeleton() {
  return (
    <section className="card meal-skeleton" aria-busy="true" aria-label="Analyzing meal">
      <div className="meal-skeleton__header">
        <div className="meal-skeleton__bar meal-skeleton__bar--title" />
        <div className="meal-skeleton__bar meal-skeleton__bar--sub" />
      </div>
      {[1, 2, 3].map((i) => (
        <div key={i} className="meal-skeleton__row">
          <div className="meal-skeleton__bar meal-skeleton__bar--name" />
          <div className="meal-skeleton__bar meal-skeleton__bar--num" />
          <div className="meal-skeleton__bar meal-skeleton__bar--num" />
          <div className="meal-skeleton__bar meal-skeleton__bar--num" />
        </div>
      ))}
      <p className="meal-skeleton__hint">GPT-4o is identifying foods and estimating portions…</p>
    </section>
  )
}

// ── Step 6 — editable item row ────────────────────────────────────────────────
function ItemRow({ item, onGramsChange, onNameCommit, onDelete }) {
  const [editName,  setEditName]  = useState(item.name)
  const [editGrams, setEditGrams] = useState(String(item.grams))

  // Sync if parent updates the item (e.g. after re-lookup)
  useEffect(() => { setEditName(item.name)         }, [item.name])
  useEffect(() => { setEditGrams(String(item.grams))}, [item.grams])

  function commitName() {
    const trimmed = editName.trim()
    if (trimmed && trimmed !== item.name) onNameCommit(item.id, trimmed)
    else setEditName(item.name)
  }

  function commitGrams() {
    const g = Math.max(1, parseInt(editGrams, 10) || 1)
    setEditGrams(String(g))
    onGramsChange(item.id, g)
  }

  const scaled = scale(item.per_100g, item.grams)

  return (
    <tr className={`vision-table__row vision-table__row--${item.confidence} ${item.fetching ? 'vision-table__row--loading' : ''}`}>
      <td className="vision-table__name-cell">
        <input
          className="vision-input vision-input--name"
          value={editName}
          onChange={e => setEditName(e.target.value)}
          onBlur={commitName}
          onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
          disabled={item.fetching}
        />
        <span className="vision-table__src">{item.source}</span>
        {item.fetching && <span className="vision-spinner" aria-label="Looking up…" />}
      </td>
      <td>
        <input
          className="vision-input vision-input--grams"
          type="number"
          min="1"
          value={editGrams}
          onChange={e => setEditGrams(e.target.value)}
          onBlur={commitGrams}
          onKeyDown={e => e.key === 'Enter' && e.currentTarget.blur()}
        />
      </td>
      <td><strong>{scaled.calories}</strong></td>
      <td>{scaled.protein}g</td>
      <td>{scaled.carbs}g</td>
      <td>{scaled.fat}g</td>
      <td>
        <button type="button" className="vision-delete" onClick={() => onDelete(item.id)} title="Remove">✕</button>
      </td>
    </tr>
  )
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function MealAnalysisPage({ profile, onBack, onSaveMeal }) {
  const fileInputRef = useRef(null)
  const videoRef     = useRef(null)
  const streamRef    = useRef(null)

  // phases: idle | previewing | analyzing | results
  const [phase,        setPhase]        = useState('idle')
  const [previewUrl,   setPreviewUrl]   = useState(null)
  const [imageB64,     setImageB64]     = useState(null)
  const [fileName,     setFileName]     = useState('')
  const [cameraOpen,   setCameraOpen]   = useState(false)
  const [cameraError,  setCameraError]  = useState('')
  const [error,        setError]        = useState('')
  const [notes,        setNotes]        = useState('')

  // Step 6 — editable items list
  const [items,  setItems]  = useState([])
  const [addName, setAddName] = useState('')
  const [adding,  setAdding]  = useState(false)

  // Step 8 — save state
  const [saved,  setSaved]  = useState(false)

  // ── Computed totals (live, from current items) ───────────────────────────
  const totals = useMemo(() => {
    if (!items.length) return { calories: 0, protein: 0, fat: 0, carbs: 0, grams: 0 }
    const s = items.reduce(
      (acc, item) => {
        const sc = scale(item.per_100g, item.grams)
        return {
          calories: acc.calories + sc.calories,
          protein:  acc.protein  + sc.protein,
          fat:      acc.fat      + sc.fat,
          carbs:    acc.carbs    + sc.carbs,
          grams:    acc.grams    + item.grams,
        }
      },
      { calories: 0, protein: 0, fat: 0, carbs: 0, grams: 0 },
    )
    return {
      calories: Math.round(s.calories * 10) / 10,
      protein:  Math.round(s.protein  * 10) / 10,
      fat:      Math.round(s.fat      * 10) / 10,
      carbs:    Math.round(s.carbs    * 10) / 10,
      grams:    Math.round(s.grams),
    }
  }, [items])

  const assessment = useMemo(
    () => (items.length ? assess(totals, profile.targets) : null),
    [totals, items.length, profile.targets],
  )

  // ── Camera lifecycle ─────────────────────────────────────────────────────
  function stopCamera() {
    stopStream(streamRef.current)
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setCameraOpen(false)
  }
  useEffect(() => () => stopCamera(), [])
  useEffect(() => {
    if (!cameraOpen || !videoRef.current || !streamRef.current) return
    videoRef.current.srcObject = streamRef.current
    videoRef.current.play().catch(() => {})
  }, [cameraOpen])

  // ── Image ingestion ──────────────────────────────────────────────────────
  async function ingestBlob(blob, name) {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(URL.createObjectURL(blob))
    setFileName(name)
    setError('')
    setItems([])
    try {
      const b64 = await compressToBase64(blob)
      setImageB64(b64)
      setPhase('previewing')
    } catch {
      setError('Could not process the image. Please try another file.')
      setPhase('idle')
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) { setError('Please choose an image file.'); return }
    stopCamera()
    ingestBlob(file, file.name)
  }

  async function openCamera() {
    setCameraError(''); setError(''); setItems([])
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError('Camera API not available. Use Chrome, Safari, or Firefox on localhost.')
      return
    }
    stopCamera()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      })
      streamRef.current = stream
      setCameraOpen(true)
    } catch (err) {
      const n = err?.name || ''
      if (n === 'NotAllowedError' || n === 'PermissionDeniedError') {
        setCameraError('Camera blocked. On Mac: System Settings → Privacy & Security → Camera → enable your browser, then reload.')
      } else if (n === 'NotFoundError') {
        setCameraError('No camera found on this device.')
      } else {
        setCameraError(`Could not open camera: ${err?.message || 'unknown error'}`)
      }
    }
  }

  function captureFromCamera() {
    const video = videoRef.current
    if (!video?.videoWidth) return
    const canvas = document.createElement('canvas')
    canvas.width = video.videoWidth; canvas.height = video.videoHeight
    canvas.getContext('2d').drawImage(video, 0, 0)
    canvas.toBlob((blob) => {
      if (!blob) return
      stopCamera()
      ingestBlob(blob, `camera-${new Date().toISOString().slice(11,19).replace(/:/g,'-')}.jpg`)
    }, 'image/jpeg', 0.92)
  }

  function openUpload() {
    stopCamera(); setCameraError(''); setError(''); setItems([])
    fileInputRef.current?.click()
  }

  function clearPhoto() {
    stopCamera()
    if (previewUrl) URL.revokeObjectURL(previewUrl)
    setPreviewUrl(null); setImageB64(null); setFileName('')
    setItems([]); setCameraError(''); setError(''); setSaved(false)
    setPhase('idle')
  }

  // ── Analyze ──────────────────────────────────────────────────────────────
  async function handleAnalyze() {
    if (!imageB64) return
    setPhase('analyzing'); setError(''); setSaved(false)
    try {
      const res  = await fetch(`${BACKEND}/api/analyze-image`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          image_b64: imageB64,
          profile: {
            weight_goal: profile.weightGoal || 'maintain',
            age:         Number(profile.age) || null,
            targets: profile.targets || {},
          },
        }),
      })
      const data = await res.json()
      if (data.error) { setError(data.error); setPhase('previewing'); return }

      // Convert backend items to editable state
      setItems(data.items.map((item, i) => ({
        id:         crypto.randomUUID(),
        name:       item.name,
        grams:      item.grams,
        confidence: item.confidence,
        source:     item.source,
        fetching:   false,
        per_100g: {
          calories:  item.per_100g?.calories  ?? (item.calories  / item.grams * 100),
          protein_g: item.per_100g?.protein_g ?? (item.protein   / item.grams * 100),
          fat_g:     item.per_100g?.fat_g     ?? (item.fat       / item.grams * 100),
          carbs_g:   item.per_100g?.carbs_g   ?? (item.carbs     / item.grams * 100),
        },
      })))
      setNotes(data.notes || '')
      setPhase('results')
    } catch {
      setError('Could not reach the backend. Is it running on port 8000?')
      setPhase('previewing')
    }
  }

  // ── Step 6 — item editing helpers ────────────────────────────────────────

  function updateGrams(id, grams) {
    setItems(prev => prev.map(it => it.id === id ? { ...it, grams } : it))
  }

  async function updateName(id, newName) {
    // Optimistically update the display name; fetch new per-100g from USDA
    setItems(prev => prev.map(it => it.id === id ? { ...it, name: newName, fetching: true } : it))
    try {
      const res  = await fetch(`${BACKEND}/api/lookup?q=${encodeURIComponent(newName)}`)
      const data = await res.json()
      if (!data.error) {
        setItems(prev => prev.map(it => it.id === id ? {
          ...it,
          fetching: false,
          source:   'USDA FDC',
          per_100g: {
            calories:  data.calories  ?? 0,
            protein_g: data.protein_g ?? 0,
            fat_g:     data.fat_g     ?? 0,
            carbs_g:   data.carbs_g   ?? 0,
          },
        } : it))
      } else {
        // USDA miss — keep the name but mark as estimate
        setItems(prev => prev.map(it => it.id === id ? { ...it, fetching: false, source: 'GPT-4o estimate' } : it))
      }
    } catch {
      setItems(prev => prev.map(it => it.id === id ? { ...it, fetching: false } : it))
    }
  }

  function deleteItem(id) {
    setItems(prev => prev.filter(it => it.id !== id))
  }

  async function handleAddItem(e) {
    e.preventDefault()
    const name = addName.trim()
    if (!name) return
    setAdding(true)
    try {
      const res  = await fetch(`${BACKEND}/api/lookup?q=${encodeURIComponent(name)}`)
      const data = await res.json()
      const per100 = data.error ? { calories: 100, protein_g: 5, fat_g: 3, carbs_g: 10 } : {
        calories:  data.calories  ?? 0,
        protein_g: data.protein_g ?? 0,
        fat_g:     data.fat_g     ?? 0,
        carbs_g:   data.carbs_g   ?? 0,
      }
      setItems(prev => [...prev, {
        id:         crypto.randomUUID(),
        name,
        grams:      100,
        confidence: 'medium',
        source:     data.error ? 'GPT-4o estimate' : 'USDA FDC',
        fetching:   false,
        per_100g:   per100,
      }])
      setAddName('')
    } catch {
      // silent fail — still add with placeholders
      setItems(prev => [...prev, {
        id:         crypto.randomUUID(),
        name,
        grams:      100,
        confidence: 'low',
        source:     'manual',
        fetching:   false,
        per_100g:   { calories: 100, protein_g: 5, fat_g: 3, carbs_g: 10 },
      }])
      setAddName('')
    } finally {
      setAdding(false)
    }
  }

  // ── Step 8 — save ─────────────────────────────────────────────────────────
  function handleSave() {
    const names = items.map(i => i.name)
    const title = names.slice(0, 3).join(' + ') + (names.length > 3 ? ` +${names.length - 3} more` : '')
    onSaveMeal({
      title,
      calories:  totals.calories,
      protein:   totals.protein,
      carbs:     totals.carbs,
      fat:       totals.fat,
      portionG:  totals.grams,
      items,
      savedAt:   new Date().toISOString(),
    })
    setSaved(true)
    setTimeout(() => onBack(), 1000)
  }

  function handleBack() { stopCamera(); onBack() }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="pipeline-screen">
      <button type="button" className="link-back" onClick={handleBack}>← Back to profile</button>

      <header className="card page-header pipeline-screen__header">
        <h1>Analyze my meal</h1>
        <p className="subtitle">
          Photo → GPT-4o identifies foods and estimates portions — {profile.name}.
        </p>
      </header>

      <input ref={fileInputRef} type="file" accept="image/*" className="meal-file-input"
        onChange={handleFileChange} aria-hidden="true" tabIndex={-1} />

      {(cameraError || error) && <p className="error-banner">{cameraError || error}</p>}

      {/* Camera live view */}
      {cameraOpen && (
        <section className="card meal-upload">
          <div className="meal-camera">
            <video ref={videoRef} className="meal-camera__video" playsInline muted autoPlay />
            <div className="meal-upload__actions">
              <button type="button" className="primary" onClick={captureFromCamera}>Capture photo</button>
              <button type="button" className="secondary" onClick={stopCamera}>Cancel</button>
            </div>
            <p className="section-hint">Point at your plate, then capture.</p>
          </div>
        </section>
      )}

      {/* Idle — no image */}
      {!cameraOpen && phase === 'idle' && (
        <section className="card meal-upload">
          <div className="meal-upload__placeholder">
            <span className="meal-upload__placeholder-icon">📷</span>
            <p className="meal-upload__placeholder-text">Take or upload a photo of your meal</p>
            <p className="section-hint">GPT-4o will identify each food item and estimate its weight in grams.</p>
          </div>
          <div className="meal-upload__actions">
            <button type="button" className="primary"          onClick={openUpload}>Upload photo</button>
            <button type="button" className="secondary accent" onClick={openCamera}>Take photo</button>
          </div>
        </section>
      )}

      {/* Previewing — image ready */}
      {!cameraOpen && phase === 'previewing' && previewUrl && (
        <section className="card meal-upload">
          <div className="meal-preview">
            <img src={previewUrl} alt="Meal preview" className="meal-preview__img" />
            {fileName && <p className="meal-file-name">{fileName}</p>}
          </div>
          <div className="meal-upload__actions">
            <button type="button" className="primary"    onClick={handleAnalyze}>Analyze meal</button>
            <button type="button" className="secondary"  onClick={clearPhoto}>Choose another</button>
          </div>
          <p className="section-hint">Image compressed and ready — tap Analyze to send to GPT-4o.</p>
        </section>
      )}

      {/* Analyzing — skeleton */}
      {phase === 'analyzing' && <AnalyzingSkeleton />}

      {/* Results — steps 6 + 7 + 8 */}
      {phase === 'results' && items.length > 0 && (
        <>
          {/* ── Step 6: editable table ─────────────────────────────── */}
          <section className="card meal-result">
            <h2 className="section-title-plain">Detected items</h2>
            {notes && <p className="section-hint" style={{ marginBottom: '0.75rem' }}>{notes}</p>}

            <p className="section-hint" style={{ marginBottom: '0.5rem' }}>
              Edit any name or gram weight — macros update instantly.
            </p>

            <div className="vision-table-wrap">
              <table className="vision-table">
                <thead>
                  <tr>
                    <th>Food</th>
                    <th>g</th>
                    <th>kcal</th>
                    <th>P</th>
                    <th>C</th>
                    <th>F</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {items.map(item => (
                    <ItemRow
                      key={item.id}
                      item={item}
                      onGramsChange={updateGrams}
                      onNameCommit={updateName}
                      onDelete={deleteItem}
                    />
                  ))}
                </tbody>
                <tfoot>
                  <tr className="vision-table__total">
                    <td>Total</td>
                    <td>{totals.grams}g</td>
                    <td><strong>{totals.calories}</strong></td>
                    <td>{totals.protein}g</td>
                    <td>{totals.carbs}g</td>
                    <td>{totals.fat}g</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Add item row */}
            <form className="vision-add-row" onSubmit={handleAddItem}>
              <input
                className="vision-input vision-input--add"
                placeholder="Add food item…"
                value={addName}
                onChange={e => setAddName(e.target.value)}
                disabled={adding}
              />
              <button type="submit" className="secondary small" disabled={!addName.trim() || adding}>
                {adding ? '…' : '+ Add'}
              </button>
            </form>
          </section>

          {/* ── Step 7: assessment badge ────────────────────────────── */}
          {assessment && (
            <section className="card meal-assess">
              <div className={`assess-badge ${assessment.cls}`}>{assessment.label}</div>
              <p className="assess-advice">{assessment.advice}</p>
              {assessment.macroAdvice.length > 0 && (
                <ul className="assess-macros">
                  {assessment.macroAdvice.map((a, i) => <li key={i}>{a}</li>)}
                </ul>
              )}
              <p className="section-hint">
                vs your per-meal target:{' '}
                {Math.round((profile.targets?.calories || 2000) / 3)} kcal ·{' '}
                {Math.round((profile.targets?.protein  || 120)  / 3)}g protein
              </p>
            </section>
          )}

          {/* ── Step 8: save action bar ─────────────────────────────── */}
          <div className="chat-actions">
            {saved ? (
              <span className="save-ok">Saved ✓</span>
            ) : (
              <>
                <button type="button" className="primary" onClick={handleSave} disabled={items.length === 0}>
                  Save {totals.grams}g to profile →
                </button>
                <button type="button" className="secondary" onClick={clearPhoto}>
                  ↩ New photo
                </button>
              </>
            )}
          </div>
        </>
      )}

      {/* No items detected */}
      {phase === 'results' && items.length === 0 && (
        <section className="card meal-result">
          <p className="section-hint" style={{ textAlign: 'center', padding: '1rem' }}>
            No food items were detected. Try a clearer photo or better lighting.
          </p>
          <div className="meal-upload__actions" style={{ justifyContent: 'center' }}>
            <button type="button" className="secondary" onClick={clearPhoto}>Try another photo</button>
          </div>
        </section>
      )}
    </div>
  )
}
