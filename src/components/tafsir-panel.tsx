import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpenText, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DialogPortal } from '@/components/dialog-portal'
import { toArabicDigits } from '@/components/ornaments'
import { getSurah } from '@/lib/quran-data'
import type { QuranAyah, TafsirDefinition, TafsirId, TafsirResult } from '@/lib/wird-types'

export function TafsirPanel({ open, ayah, onClose, onNavigate }: {
  open: boolean
  ayah: QuranAyah | null
  onClose: () => void
  onNavigate: (ayah: QuranAyah) => void
}) {
  const [mounted, setMounted] = useState(open)
  const [closing, setClosing] = useState(false)
  const [definitions, setDefinitions] = useState<TafsirDefinition[]>([])
  const [selectedId, setSelectedId] = useState<TafsirId | null>(null)
  const [result, setResult] = useState<TafsirResult | null>(null)
  const [registryLoading, setRegistryLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [ayahExpanded, setAyahExpanded] = useState(true)
  const requestIdRef = useRef(0)
  const panelRef = useRef<HTMLElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const onCloseRef = useRef(onClose)

  const selectedDefinition = definitions.find((definition) => definition.id === selectedId) ?? null
  const surah = ayah ? getSurah(ayah.surahNumber) : null
  const available = useMemo(
    () => definitions.filter((definition) => definition.availability === 'available'),
    [definitions],
  )

  useEffect(() => {
    if (open) {
      setMounted(true)
      setClosing(false)
      return
    }
    if (!mounted) return
    setClosing(true)
    const timer = window.setTimeout(() => {
      setMounted(false)
      setClosing(false)
    }, 200)
    return () => window.clearTimeout(timer)
  }, [mounted, open])

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    if (!open || !window.wird) return
    let cancelled = false
    setRegistryLoading(true)
    setError(null)
    void Promise.all([window.wird.tafsir.list(), window.wird.tafsir.getSelected()])
      .then(([nextDefinitions, nextSelected]) => {
        if (cancelled) return
        setDefinitions(nextDefinitions)
        setSelectedId(nextSelected)
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : 'تعذر تحميل قائمة التفاسير.')
      })
      .finally(() => {
        if (!cancelled) setRegistryLoading(false)
      })
    return () => { cancelled = true }
  }, [open])

  useEffect(() => {
    if (!open || !ayah || !selectedId || !window.wird) return
    const requestId = ++requestIdRef.current
    setLoading(true)
    setError(null)
    setResult(null)
    void window.wird.tafsir.get({
      tafsirId: selectedId,
      ayahKey: `${ayah.surahNumber}:${ayah.ayahNumber}`,
    }).then((nextResult) => {
      if (requestId === requestIdRef.current) setResult(nextResult)
    }).catch((caught) => {
      if (requestId === requestIdRef.current) {
        setError(caught instanceof Error ? caught.message : 'تعذر تحميل نص التفسير.')
      }
    }).finally(() => {
      if (requestId === requestIdRef.current) setLoading(false)
    })
  }, [ayah, open, selectedId])

  useEffect(() => {
    if (!open) return
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const frame = window.requestAnimationFrame(() => {
      panelRef.current?.querySelector<HTMLElement>('button, select, [tabindex]:not([tabindex="-1"])')?.focus()
    })
    const trapFocus = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onCloseRef.current()
        return
      }
      if (event.key !== 'Tab' || !panelRef.current) return
      const focusable = Array.from(panelRef.current.querySelectorAll<HTMLElement>(
        'button:not(:disabled), select:not(:disabled), [href], [tabindex]:not([tabindex="-1"])',
      ))
      if (!focusable.length) return
      const first = focusable[0]
      const last = focusable.at(-1) ?? first
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    window.addEventListener('keydown', trapFocus)
    return () => {
      window.cancelAnimationFrame(frame)
      window.removeEventListener('keydown', trapFocus)
      previousFocusRef.current?.focus({ preventScroll: true })
    }
  }, [open])

  async function selectTafsir(value: string) {
    if (!window.wird) return
    const next = value as TafsirId
    setSelectedId(next)
    try {
      await window.wird.tafsir.setSelected(next)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'تعذر حفظ اختيار التفسير.')
    }
  }

  async function moveAyah(change: -1 | 1) {
    if (!ayah || !surah || !window.wird) return
    const nextNumber = ayah.ayahNumber + change
    if (nextNumber < 1 || nextNumber > surah.ayahCount) return
    const nextAyah = await window.wird.quran.getAyah(ayah.surahNumber, nextNumber)
    if (nextAyah) onNavigate(nextAyah)
  }

  if (!mounted) return null
  const firstCovered = result?.coveredAyahKeys[0]?.split(':').map(Number)
  const lastCovered = result?.coveredAyahKeys.at(-1)?.split(':').map(Number)

  return (
    <DialogPortal>
      <button
        className={closing ? 'tafsir-panel-backdrop is-closing' : 'tafsir-panel-backdrop'}
        type="button"
        aria-label="إغلاق التفسير"
        onClick={onClose}
      />
      <aside
        ref={panelRef}
        className={closing ? 'tafsir-panel is-closing' : 'tafsir-panel'}
        dir="rtl"
        role="dialog"
        aria-modal="true"
        aria-hidden={closing || undefined}
        aria-label="تفسير الآية"
      >
        <header className="tafsir-panel-header">
          <span><BookOpenText /></span>
          <div><h2>تفسير الآية</h2><small>قراءة محلية دون إنترنت</small></div>
          <Button size="icon-sm" variant="ghost" aria-label="إغلاق" onClick={onClose}><X /></Button>
        </header>

        {ayah && (
          <section className={ayahExpanded ? 'tafsir-ayah-card is-expanded' : 'tafsir-ayah-card'}>
            <button
              className="tafsir-ayah-toggle"
              type="button"
              onClick={() => setAyahExpanded((expanded) => !expanded)}
              aria-expanded={ayahExpanded}
            >
              <span><strong>سورة {ayah.surahName}</strong><small>الآية {toArabicDigits(ayah.ayahNumber)}</small></span>
              {ayahExpanded ? <ChevronUp /> : <ChevronDown />}
            </button>
            {ayahExpanded && <p className="quran-text">{ayah.text}</p>}
          </section>
        )}

        {registryLoading ? (
          <p className='tafsir-state'><Loader2 className='animate-spin' />جاري تحميل قائمة التفاسير…</p>
        ) : available.length > 0 ? (
          <div className="tafsir-picker">
            <label htmlFor="tafsir-select">التفسير</label>
            <select id="tafsir-select" value={selectedId ?? ''} onChange={(event) => void selectTafsir(event.target.value)}>
              {definitions.map((definition) => (
                <option key={definition.id} value={definition.id} disabled={definition.availability !== 'available'}>
                  {definition.shortName}{definition.availability === 'missing' ? ' — غير متوفر' : ''}
                </option>
              ))}
            </select>
            {selectedDefinition && <p>{selectedDefinition.description}</p>}
          </div>
        ) : (
          <p className="tafsir-state is-error">لا تتوفر ملفات التفاسير داخل التطبيق.</p>
        )}

        <div className="tafsir-content" aria-live="polite">
          {loading && <p className="tafsir-state"><Loader2 className="animate-spin" />جاري تحميل التفسير…</p>}
          {!loading && error && <p className="tafsir-state is-error">{error}</p>}
          {!loading && !error && selectedId && !result && (
            <p className="tafsir-state">لا يتوفر نص لهذا الموضع في التفسير المحدد.</p>
          )}
          {!loading && result && (
            <>
              {result.isGrouped && firstCovered && lastCovered && (
                <p className="tafsir-group-notice">
                  هذا التفسير يشمل الآيات {toArabicDigits(firstCovered[1])}–{toArabicDigits(lastCovered[1])}.
                </p>
              )}
              <div
                className="tafsir-text"
                // The Main process returns allowlisted, sanitized local HTML only.
                dangerouslySetInnerHTML={{ __html: result.textHtml }}
              />
            </>
          )}
        </div>

        <footer className="tafsir-panel-footer">
          <div className="tafsir-navigation">
            <Button size="sm" variant="outline" disabled={!ayah || ayah.ayahNumber <= 1} onClick={() => void moveAyah(-1)}><ChevronRight />السابقة</Button>
            <Button size="sm" variant="outline" disabled={!ayah || !surah || ayah.ayahNumber >= surah.ayahCount} onClick={() => void moveAyah(1)}>التالية<ChevronLeft /></Button>
          </div>
          <small>المصدر: QUL by Tarteel</small>
        </footer>
      </aside>
    </DialogPortal>
  )
}
