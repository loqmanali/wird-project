import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const { WirdService } = require('../electron/dist/services/wird-service.js')

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-phase6-01-'))
let quran
let user

try {
  quran = new QuranDatabase(path.resolve('resources/quran.db'))
  user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const service = new WirdService(quran, user)

  const tables = user.database
    .prepare(
      `SELECT name FROM sqlite_master
       WHERE type = 'table' AND name IN ('spiritual_messages', 'spiritual_message_state')`,
    )
    .all()
    .map((row) => row.name)
  assert.deepEqual(
    tables.sort(),
    ['spiritual_message_state', 'spiritual_messages'],
    'Spiritual-message tables were not created',
  )

  const messageCount = Number(
    user.database.prepare('SELECT COUNT(*) AS count FROM spiritual_messages').get().count,
  )
  assert.ok(messageCount >= 20, 'Local spiritual-message seed is incomplete')

  const storedVerse = user.database
    .prepare(
      `SELECT text, surah_number AS surah, ayah_start AS start, ayah_end AS end
       FROM spiritual_messages WHERE type = 'verse' LIMIT 1`,
    )
    .get()
  assert.equal(storedVerse.text, null, 'A Quran verse was copied into the user database')
  assert.ok(storedVerse.surah && storedVerse.start, 'Verse reference was not stored')

  service.updateSettings({
    spiritualMessagesEnabled: true,
    spiritualContentMode: 'verse_dua',
  })
  const verseCard = service.getSpiritualMessage('app_open')
  const sourceAyah = quran.getAyah(13, 28)
  assert.equal(verseCard.type, 'verse')
  assert.equal(verseCard.text, sourceAyah.text, 'Verse text did not come from quran.db')
  assert.match(verseCard.reference, /28/, 'Verse reference is missing its ayah number')

  service.updateSettings({ spiritualContentMode: 'all' })
  const first = service.getSpiritualMessage('weekly_summary')
  const second = service.getSpiritualMessage('weekly_summary')
  assert.notEqual(first.id, second.id, 'The same card was shown twice consecutively')

  service.updateSettings({ spiritualContentMode: 'hadith' })
  const hadith = service.getSpiritualMessage('session_completed')
  assert.equal(hadith.type, 'hadith')
  assert.ok(hadith.source && hadith.reference && hadith.grade && hadith.reviewUrl)

  service.updateSettings({ spiritualMessagesEnabled: false })
  assert.equal(
    service.getSpiritualMessage('session_start'),
    null,
    'Disabled spiritual messages still return content',
  )

  service.updateSettings({
    spiritualMessagesEnabled: true,
    spiritualContentMode: 'encouragement',
  })
  const encouragement = service.getSpiritualMessage('session_start')
  assert.equal(encouragement.source, 'رسالة من وِرد')

  service.savePlan({
    startType: 'quran',
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '23:59', durationMinutes: 20 }],
  })
  const session = service.getTodaySessions()[0]
  user.database
    .prepare(`UPDATE reading_sessions SET status = 'skipped' WHERE id = ?`)
    .run(session.id)
  service.updateSettings({ spiritualMessagesEnabled: false })
  assert.equal(service.getSpiritualMessage('app_open'), null)
  service.updateSettings({ spiritualMessagesEnabled: true })
  const missed = service.getSpiritualMessage('app_open')
  assert.equal(
    missed.occasion,
    'session_missed',
    'A missed session was consumed while spiritual cards were disabled',
  )
  const ordinaryOpen = service.getSpiritualMessage('app_open')
  assert.equal(ordinaryOpen.occasion, 'app_open', 'The same missed session was reported twice')

  console.log('Phase 6.01 spiritual-card tests passed')
  console.log('')
  console.log('Local schema and seed: passed')
  console.log('Quran references only in user.db: passed')
  console.log('Verse text loaded exactly from quran.db: passed')
  console.log('Content filters and disable setting: passed')
  console.log('Hadith metadata: passed')
  console.log('Consecutive-card deduplication: passed')
  console.log('One-time missed-session occasion: passed')
} finally {
  user?.close()
  quran?.close()
  const resolvedTemp = path.resolve(temporaryDirectory)
  if (resolvedTemp.startsWith(path.resolve(os.tmpdir()) + path.sep)) {
    fs.rmSync(resolvedTemp, { recursive: true, force: true })
  }
}
