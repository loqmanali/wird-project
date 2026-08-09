import { app } from 'electron'
import { execFile } from 'node:child_process'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { promisify } from 'node:util'
// `import type` is load-bearing: session-task-scheduler imports the class below, so a
// value import here would close a require() cycle at runtime.
import type { SessionTaskScheduler } from './session-task-scheduler'

const execFileAsync = promisify(execFile)

export type MacLaunchAgentSuffix = 'session' | 'pre-session'

export function macLaunchAgentLabel(isPackaged: boolean, suffix: MacLaunchAgentSuffix): string {
  return `com.wird.desktop${isPackaged ? '' : '.dev'}.${suffix}`
}

export function buildMacProgramArguments(input: {
  isPackaged: boolean
  bundlePath: string
  execPath: string
  appPath: string
  argument: string
}): string[] {
  // `open -n` forces a new process, so the single-instance lock fails and argv is
  // forwarded to the running app through `second-instance` — the same path Windows takes.
  return input.isPackaged
    ? ['/usr/bin/open', '-n', '-a', input.bundlePath, '--args', input.argument]
    : [input.execPath, input.appPath, input.argument]
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

export function buildMacLaunchAgentPlist(input: {
  label: string
  programArguments: string[]
  scheduledAt: Date
}): string {
  const { label, programArguments, scheduledAt } = input
  if (!Number.isFinite(scheduledAt.getTime())) throw new Error('Invalid scheduled task time')
  if (programArguments.length === 0) {
    throw new Error('A launch agent needs at least one program argument')
  }
  const args = programArguments
    .map((value) => `    <string>${escapeXml(value)}</string>`)
    .join('\n')
  // ponytail: StartCalendarInterval has no year field, so a plist left behind for a
  // whole year fires once more on the same date. Every app launch reschedules and
  // rewrites or removes it. If that ever matters, have the app bootout its own agent
  // on startup when argv carries --open-session.
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${escapeXml(label)}</string>
  <key>ProgramArguments</key>
  <array>
${args}
  </array>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Month</key>
    <integer>${scheduledAt.getMonth() + 1}</integer>
    <key>Day</key>
    <integer>${scheduledAt.getDate()}</integer>
    <key>Hour</key>
    <integer>${scheduledAt.getHours()}</integer>
    <key>Minute</key>
    <integer>${scheduledAt.getMinutes()}</integer>
  </dict>
  <key>RunAtLoad</key>
  <false/>
</dict>
</plist>
`
}

export class MacLaunchAgentScheduler implements SessionTaskScheduler {
  private readonly enabled =
    process.platform === 'darwin' &&
    (app.isPackaged || process.env.WIRD_ENABLE_TASK_SCHEDULER === '1')

  private label(suffix: MacLaunchAgentSuffix): string {
    return macLaunchAgentLabel(app.isPackaged, suffix)
  }

  private plistPath(label: string): string {
    return path.join(os.homedir(), 'Library', 'LaunchAgents', `${label}.plist`)
  }

  private domainTarget(label?: string): string {
    const uid = process.getuid?.() ?? 0
    return label ? `gui/${uid}/${label}` : `gui/${uid}`
  }

  private async bootout(label: string): Promise<void> {
    try {
      await execFileAsync('/bin/launchctl', ['bootout', this.domainTarget(label)])
    } catch {
      // Not currently loaded — nothing to unload.
    }
  }

  private async removeNamed(label: string): Promise<void> {
    if (!this.enabled) return
    await this.bootout(label)
    await fs.rm(this.plistPath(label), { force: true })
  }

  async remove(): Promise<void> {
    await this.removeNamed(this.label('session'))
  }

  async removePreSession(): Promise<void> {
    await this.removeNamed(this.label('pre-session'))
  }

  async schedule(sessionIdValue: number, scheduledAt: Date): Promise<void> {
    await this.scheduleNamed(
      sessionIdValue,
      scheduledAt,
      'session',
      `--open-session=${sessionIdValue}`,
    )
  }

  async schedulePreSession(sessionIdValue: number, scheduledAt: Date): Promise<void> {
    await this.scheduleNamed(
      sessionIdValue,
      new Date(scheduledAt.getTime() - 60_000),
      'pre-session',
      `--pre-session=${sessionIdValue}`,
    )
  }

  private async scheduleNamed(
    sessionIdValue: number,
    scheduledAt: Date,
    suffix: MacLaunchAgentSuffix,
    argument: string,
  ): Promise<void> {
    if (!this.enabled) return
    if (!Number.isSafeInteger(sessionIdValue) || sessionIdValue < 1) {
      throw new Error('Invalid scheduled session id')
    }
    const label = this.label(suffix)
    if (!Number.isFinite(scheduledAt.getTime()) || scheduledAt.getTime() <= Date.now()) {
      await this.removeNamed(label)
      return
    }

    const contents = buildMacLaunchAgentPlist({
      label,
      programArguments: buildMacProgramArguments({
        isPackaged: app.isPackaged,
        bundlePath: path.resolve(app.getPath('exe'), '..', '..', '..'),
        execPath: process.execPath,
        appPath: app.getAppPath(),
        argument,
      }),
      scheduledAt,
    })

    const plistPath = this.plistPath(label)
    await fs.mkdir(path.dirname(plistPath), { recursive: true })
    await fs.writeFile(plistPath, contents, 'utf8')
    await this.bootout(label)
    await execFileAsync('/bin/launchctl', ['bootstrap', this.domainTarget(), plistPath])
  }
}
