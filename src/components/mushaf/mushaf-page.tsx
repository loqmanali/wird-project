import { AyahLine } from './ayah-line'
import { MushafPageFooter } from './mushaf-page-footer'
import { MushafPageHeader } from './mushaf-page-header'
import { SurahDivider } from './surah-divider'
import type { QuranAyah } from '@/lib/wird-types'

export function MushafPage({ page, ayahs, showNumbers, fontSize, startGlobal, selectedGlobal, onSelect }: {
  page: number
  ayahs: QuranAyah[]
  showNumbers: boolean
  fontSize: number
  startGlobal: number | null
  selectedGlobal: number | null
  onSelect: (ayah: QuranAyah) => void
}) {
  const names = [...new Set(ayahs.map((ayah) => ayah.surahName))]
  return (
    <article className="mushaf-page" data-page={page}>
      <MushafPageHeader names={names} juz={ayahs[0]?.juz} />
      <div className="mushaf-page-content" style={{ '--mushaf-font-size': `${fontSize}px` } as React.CSSProperties}>
        {ayahs.map((ayah) => (
          <span key={ayah.globalNumber}>
            {ayah.ayahNumber === 1 && <SurahDivider name={ayah.surahName} number={ayah.surahNumber} />}
            <AyahLine
              ayah={ayah}
              showNumber={showNumbers}
              isStart={ayah.globalNumber === startGlobal}
              isSelected={ayah.globalNumber === selectedGlobal}
              disabled={startGlobal !== null && ayah.globalNumber < startGlobal}
              onSelect={onSelect}
            />
          </span>
        ))}
      </div>
      <MushafPageFooter page={page} />
    </article>
  )
}
