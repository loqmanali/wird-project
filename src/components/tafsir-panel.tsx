import { useEffect, useMemo, useRef, useState } from 'react'
import { BookOpenText, ChevronLeft, ChevronRight, Loader2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'
import { getSurah } from '@/lib/quran-data'
import type { QuranAyah, TafsirDefinition, TafsirId, TafsirResult } from '@/lib/wird-types'

export function TafsirPanel({ open, ayah, onClose, onNavigate }: {
  open: boolean
  ayah: QuranAyah | null
  onClose: () => void
  onNavigate: (ayah: QuranAyah) => void
}) {
  const [definitions, setDefinitions] = useState<TafsirDefinition[]>([])
  const [selectedId, setSelectedId] = useState<TafsirId | null>(null)
  const [result, setResult] = useState<TafsirResult | null>(null)
  const [registryLoading, setRegistryLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const requestIdRef = useRef(0)

  const selectedDefinition = definitions.find((definition) => definition.id === selectedId) ?? null
  const surah = ayah ? getSurah(ayah.surahNumber) : null
  const available = useMemo(
    () => definitions.filter((definition) => definition.availability === 'available'),
    [definitions],
  )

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

  if (!open) return null
  const firstCovered = result?.coveredAyahKeys[0]?.split(':').map(Number)
  const lastCovered = result?.coveredAyahKeys.at(-1)?.split(':').map(Number)

  return (
    <>
      <button className="tafsir-panel-backdrop" type="button" aria-label="إغلاق التفسير" onClick={onClose} />
      <aside className="tafsir-panel" dir="rtl" aria-label="تفسير الآية">
        <header className="tafsir-panel-header">
          <span><BookOpenText /></span>
          <div><h2>تفسير الآية</h2><small>قراءة محلية دون إنترنت</small></div>
          <Button size="icon-sm" variant="ghost" aria-label="إغلاق" onClick={onClose}><X /></Button>
        </header>

        {ayah && (
          <section className="tafsir-ayah-card">
            <div><strong>سورة {ayah.surahName}</strong><span>الآية {toArabicDigits(ayah.ayahNumber)}</span></div>
            <p className="quran-text">{ayah.text}</p>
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
    </>
  )
}
