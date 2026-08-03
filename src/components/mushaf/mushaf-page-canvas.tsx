import { useEffect, useState } from 'react'
import { AlertCircle, Loader2 } from 'lucide-react'
import { toArabicDigits } from '@/components/ornaments'
import type { MushafPageLayout } from '@/lib/wird-types'
import { MushafLine } from './mushaf-line'
import { loadMushafPageFont, preloadMushafPageFonts } from './mushaf-page-font'

export function MushafPageCanvas({ layout, selectedVerseKey, actionVerseKey, tafsirVerseKey, bookmarkedVerseKeys, startVerseKey, startGlobal, verseGlobals, onSelect, onContextSelect }: {
  layout: MushafPageLayout
  selectedVerseKey: string | null
  actionVerseKey: string | null
  tafsirVerseKey: string | null
  bookmarkedVerseKeys: Set<string>
  startVerseKey: string | null
  startGlobal: number | null
  verseGlobals: Map<string, number>
  onSelect: (verseKey: string, anchor: DOMRect) => void
  onContextSelect: (verseKey: string) => void
}) {
  const [fontState, setFontState] = useState<'loading' | 'ready' | 'error'>('loading')
  useEffect(() => {
    let cancelled = false
    setFontState('loading')
    preloadMushafPageFonts(layout.pageNumber)
    void loadMushafPageFont(layout.pageNumber)
      .then(() => !cancelled && setFontState('ready'))
      .catch(() => !cancelled && setFontState('error'))
    return () => {
      cancelled = true
    }
  }, [layout.pageNumber])

  if (fontState === 'loading') {
    return (
      <div className="mushaf-page-state mushaf-page-skeleton" aria-label="جاري تحميل صفحة المصحف">
        <Loader2 className="animate-spin" />
        <div>{Array.from({ length: 15 }, (_, index) => <i key={index} />)}</div>
      </div>
    )
  }
  if (fontState === 'error') {
    return <div className="mushaf-page-state is-error"><AlertCircle />تعذر تحميل خط QPC V2 الخاص بهذه الصفحة.</div>
  }
  return (
    <article
      data-page={layout.pageNumber}
      className={`mushaf-page-canvas mushaf-page-canvas--${layout.pageNumber <= 2 ? 'opening' : 'standard'}`}
    >
      <div
        className="mushaf-lines"
        style={{
          gridTemplateRows: `repeat(${layout.lineCount}, minmax(0, 1fr))`,
          fontFamily: `"${layout.fontName}"`,
        }}
      >
        {layout.lines.map((line) => (
          <MushafLine
            key={line.lineNumber}
            line={line}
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
        ))}
      </div>
      <footer className="qcf-page-number">{toArabicDigits(layout.pageNumber)}</footer>
    </article>
  )
}
