import type { CSSProperties } from 'react'
import { Loader2 } from 'lucide-react'
import { MushafCenterBinding } from './mushaf-center-binding'
import { MushafPageCanvas } from './mushaf-page-canvas'
import type { MushafPageLayout } from '@/lib/wird-types'

export function MushafSpread({ currentPage, layouts, loading, selectedVerseKey, actionVerseKey, tafsirVerseKey, bookmarkedVerseKeys, startVerseKey, startGlobal, verseGlobals, onSelect, onContextSelect, maxWidth, fontScale = 1, singlePage = false }: {
  currentPage: number
  layouts: Map<number, MushafPageLayout>
  loading: boolean
  selectedVerseKey: string | null
  actionVerseKey: string | null
  tafsirVerseKey: string | null
  bookmarkedVerseKeys: Set<string>
  startVerseKey: string | null
  startGlobal: number | null
  verseGlobals: Map<string, number>
  onSelect: (verseKey: string, anchor: DOMRect) => void
  onContextSelect: (verseKey: string) => void
  maxWidth?: number
  fontScale?: number
  singlePage?: boolean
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
      actionVerseKey={actionVerseKey}
      tafsirVerseKey={tafsirVerseKey}
      bookmarkedVerseKeys={bookmarkedVerseKeys}
      startVerseKey={startVerseKey}
      startGlobal={startGlobal}
      verseGlobals={verseGlobals}
      onSelect={onSelect}
      onContextSelect={onContextSelect}
    />
  )
  return (
    <section
      key={currentPage}
      className={`mushaf-spread qcf-spread${singlePage || !left ? ' is-single-page' : ''}`}
      dir="rtl"
      aria-label="مصحف المدينة"
      style={{
        '--mushaf-spread-max-width': maxWidth ? `${maxWidth}px` : undefined,
        '--qcf-font-scale': fontScale,
      } as CSSProperties}
    >
      {page(right)}
      {!singlePage && left && <><MushafCenterBinding /><div className="mushaf-left-page">{page(left)}</div></>}
    </section>
  )
}
