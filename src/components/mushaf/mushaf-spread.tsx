import { Loader2 } from 'lucide-react'
import { MushafCenterBinding } from './mushaf-center-binding'
import { MushafPage } from './mushaf-page'
import type { QuranAyah } from '@/lib/wird-types'

export function MushafSpread({ currentPage, pages, loading, showNumbers, fontSize, startGlobal, selectedGlobal, onSelect }: {
  currentPage: number
  pages: Map<number, QuranAyah[]>
  loading: boolean
  showNumbers: boolean
  fontSize: number
  startGlobal: number | null
  selectedGlobal: number | null
  onSelect: (ayah: QuranAyah) => void
}) {
  const right = pages.get(currentPage) ?? []
  const leftPage = currentPage < 604 ? currentPage + 1 : null
  const left = leftPage ? pages.get(leftPage) ?? [] : []
  if (loading && right.length === 0) {
    return <div className="mushaf-loading"><Loader2 className="animate-spin" />جاري تحميل الصفحة…</div>
  }
  return (
    <section className="mushaf-spread" dir="rtl" aria-label="المصحف المفتوح">
      <MushafPage page={currentPage} ayahs={right} showNumbers={showNumbers} fontSize={fontSize} startGlobal={startGlobal} selectedGlobal={selectedGlobal} onSelect={onSelect} />
      {leftPage && left.length > 0 && (
        <>
          <MushafCenterBinding />
          <div className="mushaf-left-page">
            <MushafPage page={leftPage} ayahs={left} showNumbers={showNumbers} fontSize={fontSize} startGlobal={startGlobal} selectedGlobal={selectedGlobal} onSelect={onSelect} />
          </div>
        </>
      )}
    </section>
  )
}
