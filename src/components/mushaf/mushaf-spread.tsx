import { Loader2 } from 'lucide-react'
import { MushafCenterBinding } from './mushaf-center-binding'
import { MushafPageCanvas } from './mushaf-page-canvas'
import type { MushafPageLayout } from '@/lib/wird-types'

export function MushafSpread({ currentPage, layouts, loading, selectedVerseKey, startVerseKey, startGlobal, verseGlobals, onSelect }: {
  currentPage: number
  layouts: Map<number, MushafPageLayout>
  loading: boolean
  selectedVerseKey: string | null
  startVerseKey: string | null
  startGlobal: number | null
  verseGlobals: Map<string, number>
  onSelect: (verseKey: string) => void
}) {
  const right = layouts.get(currentPage)
  const left = currentPage < 604 ? layouts.get(currentPage + 1) : null
  if (loading && !right) {
    return <div className="mushaf-loading"><Loader2 className="animate-spin" />جاري تحميل تخطيط الصفحة…</div>
  }
  if (!right) return <div className="mushaf-loading">بيانات تخطيط الصفحة غير متوفرة.</div>
  const page = (layout: MushafPageLayout) => (
    <MushafPageCanvas
      key={layout.pageNumber}
      layout={layout}
      selectedVerseKey={selectedVerseKey}
      startVerseKey={startVerseKey}
      startGlobal={startGlobal}
      verseGlobals={verseGlobals}
      onSelect={onSelect}
    />
  )
  return (
    <section className="mushaf-spread qcf-spread" dir="rtl" aria-label="مصحف المدينة">
      {page(right)}
      {left && <><MushafCenterBinding /><div className="mushaf-left-page">{page(left)}</div></>}
    </section>
  )
}
