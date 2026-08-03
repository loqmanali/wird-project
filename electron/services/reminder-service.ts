import type { Notification } from 'electron'
import { showSessionNotification, showTestNotification } from '../notifications/session-notification'
import { WirdService } from './wird-service'
import { WindowsTaskScheduler } from './windows-task-scheduler'

type SessionRecord = {
  id: number
  scheduledDate: string
  scheduledTime: string
  durationMinutes: number
  postponedUntil?: string | null
  status: string
}

export class ReminderService {
  private interval: NodeJS.Timeout | null = null
  private notification: Notification | null = null
  private scheduledTaskKey: string | null = null
  private preSessionTaskKey: string | null = null
  private taskStateInitialized = false

  constructor(
    private readonly wird: WirdService,
    private readonly taskScheduler: WindowsTaskScheduler,
    private readonly openSession: (sessionId: number) => void,
    private readonly onStatusChanged: () => void,
    private readonly onSessionNotification: (sessionId: number) => void,
  ) {}

  async start(): Promise<void> {
    await this.checkNow()
    this.interval = setInterval(() => {
      void this.checkNow().catch((error) => console.error('Reminder check failed', error))
    }, 30_000)
  }

  stop(): void {
    if (this.interval) clearInterval(this.interval)
    this.interval = null
    this.notification?.close()
    this.notification = null
    this.scheduledTaskKey = null
    this.preSessionTaskKey = null
    this.taskStateInitialized = false
  }

  async checkNow(): Promise<void> {
    this.wird.ensureUpcomingSessions()
    const settings = this.wird.getSettings()
    const session = this.wird.getSessionNeedingNotification() as SessionRecord | null
    if (settings.notificationsEnabled && session) {
      this.wird.markNotificationShown(session.id)
      this.notification = showSessionNotification(session, this.openSession)
      this.onSessionNotification(session.id)
      this.onStatusChanged()
    }
    await this.rescheduleTask()
  }

  async rescheduleTask(): Promise<void> {
    const session = this.wird.getNextScheduledSession() as SessionRecord | null
    if (!session || session.status !== 'scheduled') {
      if (!this.taskStateInitialized || this.scheduledTaskKey !== null) {
        await this.taskScheduler.remove()
        await this.taskScheduler.removePreSession()
      }
      this.scheduledTaskKey = null
      this.preSessionTaskKey = null
      this.taskStateInitialized = true
      return
    }
    const scheduledAt = new Date(
      session.postponedUntil ??
        `${session.scheduledDate}T${session.scheduledTime}:00`,
    )
    const taskKey = `${session.id}:${scheduledAt.toISOString()}`
    const preSessionEnabled = this.wird.getSettings().preSessionWidgetEnabled
    if (
      taskKey === this.scheduledTaskKey &&
      (preSessionEnabled ? taskKey === this.preSessionTaskKey : this.preSessionTaskKey === null)
    ) return
    if (taskKey !== this.scheduledTaskKey) {
      await this.taskScheduler.schedule(session.id, scheduledAt)
    }
    if (preSessionEnabled) {
      if (taskKey !== this.preSessionTaskKey) {
        await this.taskScheduler.schedulePreSession(session.id, scheduledAt)
        this.preSessionTaskKey = taskKey
      }
    } else {
      await this.taskScheduler.removePreSession()
      this.preSessionTaskKey = null
    }
    this.scheduledTaskKey = taskKey
    this.taskStateInitialized = true
  }

  async postpone(sessionId: number, until: string) {
    const session = this.wird.postponeSession(sessionId, until)
    await this.rescheduleTask()
    this.onStatusChanged()
    return session
  }

  testNotification(): { success: true } {
    showTestNotification()
    return { success: true }
  }
}
