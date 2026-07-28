import { StarMark } from '@/components/ornaments'

export function SurahDivider({ name, number }: { name: string; number: number }) {
  return (
    <div className="surah-divider">
      <StarMark />
      <strong>سورة {name}</strong>
      <StarMark />
      {number !== 1 && number !== 9 && (
        <span className="basmala">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</span>
      )}
    </div>
  )
}
