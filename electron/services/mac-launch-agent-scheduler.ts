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
