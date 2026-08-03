import { getSurah } from '@/lib/quran-data'
import type { MushafLine as MushafLineType } from '@/lib/wird-types'
import { MushafWord } from './mushaf-word'
import { SurahHeaderGlyph } from './surah-header-glyph'

export function MushafLine({ line, selectedVerseKey, actionVerseKey, tafsirVerseKey, bookmarkedVerseKeys, startVerseKey, startGlobal, verseGlobals, onSelect, onContextSelect }: {
  line: MushafLineType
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
  if (line.lineType === 'surah-header') {
    const surah = getSurah(line.surahNumber ?? 1)
    return (
      <div className="mushaf-line mushaf-line--surah-header">
        <SurahHeaderGlyph number={line.surahNumber ?? 1} name={surah?.name ?? ''} />
      </div>
    )
  }
  if (line.lineType === 'bismillah') {
    return <div className="mushaf-line mushaf-line--bismillah">﷽</div>
  }
  return (
    <div className={`mushaf-line mushaf-line--${line.lineType}`} data-line={line.lineNumber}>
      {line.words.map((word) => {
        const globalNumber = verseGlobals.get(word.verseKey)
        return (
          <MushafWord
            key={word.id}
            word={word}
            selected={word.verseKey === selectedVerseKey}
            actionTarget={word.verseKey === actionVerseKey}
            tafsirTarget={word.verseKey === tafsirVerseKey}
            bookmarked={bookmarkedVerseKeys.has(word.verseKey)}
            isStart={word.verseKey === startVerseKey}
            disabled={startGlobal !== null && globalNumber !== undefined && globalNumber < startGlobal}
            onSelect={onSelect}
            onContextSelect={onContextSelect}
          />
        )
      })}
    </div>
  )
}
