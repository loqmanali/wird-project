import { app } from 'electron'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
export const WIRD_TASK_NAME = 'Wird Next Reading Session'
export const WIRD_PRE_SESSION_TASK_NAME = 'Wird Pre Session Reminder'

export class WindowsTaskScheduler {
  private readonly enabled =
    process.platform === 'win32' &&
    (app.isPackaged || process.env.WIRD_ENABLE_TASK_SCHEDULER === '1')

  private async removeNamed(taskName: string): Promise<void> {
    if (!this.enabled) return
    try {
      await execFileAsync('schtasks.exe', ['/Delete', '/TN', taskName, '/F'], {
        windowsHide: true,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!message.includes('cannot find') && !message.includes('ERROR:')) throw error
    }
  }

  async remove(): Promise<void> {
    await this.removeNamed(WIRD_TASK_NAME)
  }

  async removePreSession(): Promise<void> {
    await this.removeNamed(WIRD_PRE_SESSION_TASK_NAME)
  }

  async schedule(sessionIdValue: number, scheduledAt: Date): Promise<void> {
    return this.scheduleNamed(
      sessionIdValue,
      scheduledAt,
      WIRD_TASK_NAME,
      `--open-session=${sessionIdValue}`,
    )
  }

  async schedulePreSession(sessionIdValue: number, scheduledAt: Date): Promise<void> {
    return this.scheduleNamed(
      sessionIdValue,
      new Date(scheduledAt.getTime() - 60_000),
      WIRD_PRE_SESSION_TASK_NAME,
      `--pre-session=${sessionIdValue}`,
    )
  }

  private async scheduleNamed(
    sessionIdValue: number,
    scheduledAt: Date,
    taskName: string,
    argument: string,
  ): Promise<void> {
    if (!this.enabled) return
    if (!Number.isSafeInteger(sessionIdValue) || sessionIdValue < 1) {
      throw new Error('Invalid scheduled session id')
    }
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      await this.removeNamed(taskName)
      return
    }

    const date = `${String(scheduledAt.getMonth() + 1).padStart(2, '0')}/${String(
      scheduledAt.getDate(),
    ).padStart(2, '0')}/${scheduledAt.getFullYear()}`
    const time = `${String(scheduledAt.getHours()).padStart(2, '0')}:${String(
      scheduledAt.getMinutes(),
    ).padStart(2, '0')}`
    const taskRun = `"${process.execPath}" ${argument}`

    await execFileAsync(
      'schtasks.exe',
      [
        '/Create',
        '/TN',
        taskName,
        '/TR',
        taskRun,
        '/SC',
        'ONCE',
        '/SD',
        date,
        '/ST',
        time,
        '/F',
      ],
      { windowsHide: true },
    )
  }
}
