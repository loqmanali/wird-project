import { WindowsTaskScheduler } from './windows-task-scheduler'

export interface SessionTaskScheduler {
  schedule(sessionId: number, scheduledAt: Date): Promise<void>
  schedulePreSession(sessionId: number, scheduledAt: Date): Promise<void>
  remove(): Promise<void>
  removePreSession(): Promise<void>
}

class NoopSessionTaskScheduler implements SessionTaskScheduler {
  async schedule(): Promise<void> {}
  async schedulePreSession(): Promise<void> {}
  async remove(): Promise<void> {}
  async removePreSession(): Promise<void> {}
}

export function createSessionTaskScheduler(): SessionTaskScheduler {
  if (process.platform === 'win32') return new WindowsTaskScheduler()
  return new NoopSessionTaskScheduler()
}
