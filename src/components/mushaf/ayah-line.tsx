import { AyahMarker } from '@/components/ornaments'
import { cn } from '@/lib/utils'
import type { QuranAyah } from '@/lib/wird-types'

export function AyahLine({ ayah, showNumber, isStart, isSelected, disabled, onSelect }: {
  ayah: QuranAyah
  showNumber: boolean
  isStart: boolean
  isSelected: boolean
  disabled: boolean
  onSelect: (ayah: QuranAyah) => void
}) {
  return (
    <button
      id={`ayah-${ayah.globalNumber}`}
      type="button"
      disabled={disabled}
      aria-label={`${ayah.surahName} الآية ${ayah.ayahNumber}${disabled ? '، قبل بداية الجلسة' : ''}`}
      onClick={() => onSelect(ayah)}
      className={cn('mushaf-ayah', isStart && 'is-session-start', isSelected && 'is-selected')}
    >
      {isStart && <span className="ayah-label start-label">بداية الجلسة</span>}
      {isSelected && <span className="ayah-label selected-label">آخر موضع</span>}
      <span>{ayah.text}</span>
      {showNumber && <AyahMarker number={ayah.ayahNumber} />}
    </button>
  )
}
