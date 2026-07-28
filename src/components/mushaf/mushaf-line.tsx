import { getSurah } from '@/lib/quran-data'
import type { MushafLine as MushafLineType } from '@/lib/wird-types'
import { MushafWord } from './mushaf-word'

export function MushafLine({ line, selectedVerseKey, startVerseKey, startGlobal, verseGlobals, onSelect }: {
  line: MushafLineType
  selectedVerseKey: string | null
  startVerseKey: string | null
  startGlobal: number | null
  verseGlobals: Map<string, number>
  onSelect: (verseKey: string) => void
}) {
  if (line.lineType === 'surah-header') {
    return (
      <div className="mushaf-line mushaf-line--surah-header">
        <span>سُورَةُ {getSurah(line.surahNumber ?? 1)?.name}</span>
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
            isStart={word.verseKey === startVerseKey}
            disabled={startGlobal !== null && globalNumber !== undefined && globalNumber < startGlobal}
            onSelect={onSelect}
          />
        )
      })}
    </div>
  )
}
