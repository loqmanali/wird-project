import { cn } from '@/lib/utils'
import type { MushafWord as MushafWordType } from '@/lib/wird-types'

export function MushafWord({ word, selected, isStart, disabled, onSelect }: {
  word: MushafWordType
  selected: boolean
  isStart: boolean
  disabled: boolean
  onSelect: (verseKey: string) => void
}) {
  return (
    <button
      type="button"
      tabIndex={word.wordPosition === 1 ? 0 : -1}
      disabled={disabled}
      title={word.fallbackText}
      aria-label={`${word.verseKey} ${word.fallbackText}`}
      onClick={() => onSelect(word.verseKey)}
      className={cn(
        'qcf-word',
        word.charType === 'end' && 'qcf-word--end',
        selected && 'is-selected',
        isStart && 'is-session-start',
      )}
      dangerouslySetInnerHTML={{ __html: word.codeV2 }}
    />
  )
}
