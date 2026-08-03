import { cn } from '@/lib/utils'
import type { MushafWord as MushafWordType } from '@/lib/wird-types'

export function MushafWord({ word, selected, actionTarget, tafsirTarget, bookmarked, isStart, disabled, onSelect, onContextSelect }: {
  word: MushafWordType
  selected: boolean
  actionTarget: boolean
  tafsirTarget: boolean
  bookmarked: boolean
  isStart: boolean
  disabled: boolean
  onSelect: (verseKey: string, anchor: DOMRect) => void
  onContextSelect: (verseKey: string) => void
}) {
  return (
    <button
      type="button"
      data-verse-key={word.verseKey}
      tabIndex={!disabled && word.wordPosition === 1 ? 0 : -1}
      aria-disabled={disabled}
      aria-label={`${word.verseKey} ${word.fallbackText}`}
      onClick={(event) => {
        if (!disabled) {
          onSelect(word.verseKey, event.currentTarget.getBoundingClientRect())
        }
      }}
      onContextMenu={(event) => {
        event.preventDefault()
        onContextSelect(word.verseKey)
      }}
      className={cn(
        'qcf-word',
        word.charType === 'end' && 'qcf-word--end',
        disabled && 'is-disabled',
        selected && 'is-selected',
        actionTarget && 'is-action-target',
        tafsirTarget && 'is-tafsir-target',
        bookmarked && 'is-bookmarked',
        isStart && 'is-session-start',
      )}
      dangerouslySetInnerHTML={{ __html: word.codeV2 }}
    />
  )
}
