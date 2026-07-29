import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const { WirdService } = require('../electron/dist/services/wird-service.js')

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-phase6-'))
let quran
let user
try {
  quran = new QuranDatabase(path.resolve('resources/quran.db'))
  user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const service = new WirdService(quran, user)
  service.savePlan({
    startType: 'quran',
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '23:59', durationMinutes: 20 }],
  })
  const session = service.getTodaySessions()[0]
  const effectiveAt = new Date(Date.now() + 45_000).toISOString()
  user.database
    .prepare(
      `UPDATE reading_sessions
       SET postponed_until = ?, pre_session_widget_shown_at = NULL,
           pre_session_widget_dismissed_at = NULL
       WHERE id = ?`,
    )
    .run(effectiveAt, session.id)

  const candidate = service.getPreSessionCandidate(session.id)
  assert.equal(candidate.id, session.id)
  assert.equal(candidate.status, 'scheduled')
  service.markPreSessionWidgetShown(session.id)
  assert.equal(service.getPreSessionCandidate(session.id), null)
  assert.equal(service.getSession(session.id).status, 'scheduled')

  service.postponeSession(session.id, new Date(Date.now() + 10 * 60_000).toISOString())
  const postponed = service.getSession(session.id)
  assert.equal(postponed.preSessionWidgetShownAt, null)
  assert.equal(postponed.preSessionWidgetDismissedAt, null)

  service.updateSettings({ preSessionWidgetEnabled: false })
  user.database
    .prepare('UPDATE reading_sessions SET postponed_until = ? WHERE id = ?')
    .run(new Date(Date.now() + 30_000).toISOString(), session.id)
  assert.equal(service.getPreSessionCandidate(session.id), null)

  const scheduler = fs.readFileSync('electron/services/windows-task-scheduler.ts', 'utf8')
  const widgetService = fs.readFileSync(
    'electron/services/pre-session-widget-service.ts',
    'utf8',
  )
  const widgetRenderer = fs.readFileSync(
    'src/components/pre-session-widget/pre-session-widget.tsx',
    'utf8',
  )
  const main = fs.readFileSync('electron/main.ts', 'utf8')
  const preload = fs.readFileSync('electron/pre-session-preload.ts', 'utf8')
  assert.match(scheduler, /--pre-session=\$\{sessionIdValue\}/)
  assert.match(scheduler, /scheduledAt\.getTime\(\) - 60_000/)
  assert.match(main, /commandLinePreSessionId/)
  assert.match(main, /second-instance/)
  assert.match(widgetService, /showInactive\(\)/)
  assert.match(widgetService, /getDisplayNearestPoint|workArea/)
  assert.match(widgetService, /width:\s*420/)
  assert.match(widgetService, /height:\s*260/)
  assert.match(widgetRenderer, /new Date\(data\.scheduledAt\)\.getTime\(\) - Date\.now\(\)/)
  assert.doesNotMatch(widgetRenderer, /startSession/)
  assert.doesNotMatch(preload, /BrowserWindow|shell|nodeIntegration|ipcRenderer:\s*ipcRenderer/)

  console.log('Phase 6 integration tests passed')
  console.log('')
  console.log('60-second pre-session candidate: passed')
  console.log('Duplicate prevention and dismissal state: passed')
  console.log('Postponement re-arms widget: passed')
  console.log('Setting disables widget independently: passed')
  console.log('Clock-drift-resistant countdown: passed')
  console.log('No automatic session start: passed')
  console.log('Safe limited preload bridge: passed')
  console.log('Windows --pre-session task: passed')
  console.log('Single-instance forwarding contract: passed')
  console.log('420x260 work-area positioning and showInactive: passed')
} finally {
  user?.close()
  quran?.close()
  fs.rmSync(temporaryDirectory, { recursive: true, force: true })
}
