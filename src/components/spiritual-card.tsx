import { BookHeart, BookOpenText, HeartHandshake, MessageCircleHeart, Sparkles } from 'lucide-react'
import type { SpiritualMessage } from '@/lib/wird-types'
import { cn } from '@/lib/utils'

const labels: Record<SpiritualMessage['type'], string> = {
  verse: 'آية كريمة',
  hadith: 'حديث',
  dua: 'دعاء مأثور',
  dhikr: 'ذكر',
  encouragement: 'رسالة من وِرد',
}

export function SpiritualCard({
  message,
  compact = false,
  className,
}: {
  message: SpiritualMessage
  compact?: boolean
  className?: string
}) {
  const Icon =
    message.type === 'verse'
      ? BookOpenText
      : message.type === 'hadith'
        ? BookHeart
        : message.type === 'encouragement'
          ? Sparkles
          : message.type === 'dua'
            ? HeartHandshake
            : MessageCircleHeart

  return (
    <aside className={cn('spiritual-card', compact && 'is-compact', className)}>
      <span className="spiritual-card-icon"><Icon /></span>
      <div className="spiritual-card-content">
        <small>{labels[message.type]}</small>
        <blockquote>{message.type === 'verse' ? `﴿${message.text}﴾` : message.text}</blockquote>
        <footer>
          <span>{message.source}{message.reference ? ` · ${message.reference}` : ''}</span>
          {message.grade && <b>{message.grade}</b>}
        </footer>
      </div>
    </aside>
  )
}
