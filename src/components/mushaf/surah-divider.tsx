import { SurahHeaderGlyph } from './surah-header-glyph'

export function SurahDivider({ name, number }: { name: string; number: number }) {
  return (
    <div className="surah-divider">
      <SurahHeaderGlyph number={number} name={name} />
      {number !== 1 && number !== 9 && (
        <span className="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>
      )}
    </div>
  )
}
