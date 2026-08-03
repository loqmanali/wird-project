import { cn } from '@/lib/utils'
import type { MushafWord as MushafWordType } from '@/lib/wird-types'

export function MushafWord({ word, selected, actionTarget, bookmarked, isStart, disabled, onSelect }: {
  word: MushafWordType
  selected: boolean
  actionTarget: boolean
  bookmarked: boolean
  isStart: boolean
  disabled: boolean
  onSelect: (verseKey: string, anchor: DOMRect) => void
}) {
  return (
    <button
      type="button"
      data-verse-key={word.verseKey}
      tabIndex={word.wordPosition === 1 ? 0 : -1}
      disabled={disabled}
      title={word.fallbackText}
      aria-label={`${word.verseKey} ${word.fallbackText}`}
      onClick={(event) => onSelect(word.verseKey, event.currentTarget.getBoundingClientRect())}
      className={cn(
        'qcf-word',
        word.charType === 'end' && 'qcf-word--end',
        selected && 'is-selected',
        actionTarget && 'is-action-target',
        bookmarked && 'is-bookmarked',
        isStart && 'is-session-start',
      )}
      dangerouslySetInnerHTML={{ __html: word.codeV2 }}
    />
  )
}
