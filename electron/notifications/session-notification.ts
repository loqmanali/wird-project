import { Notification } from 'electron'

function formatClock(value: string): string {
  const [hour, minute] = value.split(':').map(Number)
  return new Intl.DateTimeFormat('ar-u-nu-latn', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(2000, 0, 1, hour, minute))
}

export function showSessionNotification(
  session: {
    id: number
    scheduledTime: string
    durationMinutes: number
  },
  onClick: (sessionId: number) => void,
): Notification | null {
  if (!Notification.isSupported()) return null
  const notification = new Notification({
    title: 'حان وقت وردك',
    body: `جلسة الساعة ${formatClock(session.scheduledTime)}\nالمدة: ${session.durationMinutes} دقيقة`,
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
