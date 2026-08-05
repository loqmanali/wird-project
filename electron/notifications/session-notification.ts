import { Notification } from 'electron'
import { sessionEffectiveDate } from '../shared/session-time'

function formatClock(value: Date): string {
  return new Intl.DateTimeFormat('ar-u-nu-latn', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(value)
}

export function showSessionNotification(
  session: {
    id: number
    scheduledDate: string
    scheduledTime: string
    postponedUntil?: string | null
    durationMinutes: number
  },
  onClick: (sessionId: number) => void,
): Notification | null {
  if (!Notification.isSupported()) return null
  const notification = new Notification({
    title: 'حان وقت وردك',
    body: `جلسة الساعة ${formatClock(sessionEffectiveDate(session))}\nالمدة: ${session.durationMinutes} دقيقة`,
    silent: false,
    timeoutType: 'never',
  })
  notification.on('click', () => onClick(session.id))
  notification.show()
  return notification
}

export function showTestNotification(): Notification | null {
  if (!Notification.isSupported()) return null
  const notification = new Notification({
    title: 'وِرد',
    body: 'هذا إشعار تجريبي لتذكيرات جلسات القراءة.',
  })
  notification.show()
  return notification
}
