import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const sounds = [
  'app-open',
  'pre-session',
  'notification',
  'session-start',
  'session-completed',
]
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-spiritual-audio-'))
let user

try {
  user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const setting = user.database
    .prepare("SELECT spiritual_audio_enabled AS enabled FROM settings WHERE id = 1")
    .get()
  assert.equal(Number(setting.enabled), 1, 'Spiritual audio is not enabled by default')

  for (const sound of sounds) {
    const sourcePath = path.resolve('public', 'sounds', `${sound}.mp3`)
    const builtPath = path.resolve('dist', 'sounds', `${sound}.mp3`)
    assert.ok(fs.statSync(sourcePath).size > 0, `Missing local source audio: ${sound}`)
    assert.equal(
      fs.statSync(builtPath).size,
      fs.statSync(sourcePath).size,
      `Production build did not copy audio unchanged: ${sound}`,
    )
  }

  const manager = fs.readFileSync('electron/services/spiritual-audio-service.ts', 'utf8')
  const hook = fs.readFileSync('src/hooks/use-wird.ts', 'utf8')
  const reminders = fs.readFileSync('electron/services/reminder-service.ts', 'utf8')
  assert.match(manager, /playedEvents\.has\(eventIdValue\)/, 'Duplicate events are not blocked')
  assert.match(manager, /this\.stop\(\)[\s\S]*destination\.send/, 'Previous audio is not stopped first')
  assert.match(hook, /result\.session\.status === 'completed'[\s\S]*'session-completed'/)
  assert.doesNotMatch(reminders.match(/testNotification[\s\S]*?\n  }/)?.[0] ?? '', /onSessionNotification/)

  console.log('Spiritual audio tests passed')
  console.log('Local MP3 production paths: passed')
  console.log('Default database setting and migration: passed')
  console.log('Central stop and event deduplication: passed')
  console.log('Completed-only and non-test notification wiring: passed')
} finally {
  user?.close()
  const resolvedTemp = path.resolve(temporaryDirectory)
  if (resolvedTemp.startsWith(path.resolve(os.tmpdir()) + path.sep)) {
    fs.rmSync(resolvedTemp, { recursive: true, force: true })
  }
}
