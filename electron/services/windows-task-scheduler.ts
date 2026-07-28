import { app } from 'electron'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
export const WIRD_TASK_NAME = 'Wird Next Reading Session'

export class WindowsTaskScheduler {
  private readonly enabled =
    process.platform === 'win32' &&
    (app.isPackaged || process.env.WIRD_ENABLE_TASK_SCHEDULER === '1')

  async remove(): Promise<void> {
    if (!this.enabled) return
    try {
      await execFileAsync('schtasks.exe', ['/Delete', '/TN', WIRD_TASK_NAME, '/F'], {
        windowsHide: true,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!message.includes('cannot find') && !message.includes('ERROR:')) throw error
    }
  }

  async schedule(sessionIdValue: number, scheduledAt: Date): Promise<void> {
    if (!this.enabled) return
    if (!Number.isSafeInteger(sessionIdValue) || sessionIdValue < 1) {
      throw new Error('Invalid scheduled session id')
    }
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      await this.remove()
      return
    }

    const date = `${String(scheduledAt.getMonth() + 1).padStart(2, '0')}/${String(
      scheduledAt.getDate(),
    ).padStart(2, '0')}/${scheduledAt.getFullYear()}`
    const time = `${String(scheduledAt.getHours()).padStart(2, '0')}:${String(
      scheduledAt.getMinutes(),
    ).padStart(2, '0')}`
    const taskRun = `"${process.execPath}" --open-session=${sessionIdValue}`

    await execFileAsync(
      'schtasks.exe',
      [
        '/Create',
        '/TN',
        WIRD_TASK_NAME,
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
