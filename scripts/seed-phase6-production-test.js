import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const { WirdService } = require('../electron/dist/services/wird-service.js')

const targetDirectory = path.resolve(process.argv[2])
fs.mkdirSync(targetDirectory, { recursive: true })
const quran = new QuranDatabase(path.resolve('resources/quran.db'))
const user = new UserDatabase(path.join(targetDirectory, 'user.db'))
const wird = new WirdService(quran, user)
const requestedPage = Number(process.argv[4])
const postponedSeconds = Number(process.argv[5])
wird.savePlan({
  startType: Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 604 ? 'page' : 'quran',
  startPage: Number.isInteger(requestedPage) && requestedPage >= 1 && requestedPage <= 604 ? requestedPage : undefined,
  sessionsPerDay: 1,
  repeatMode: 'daily',
  repeatDays: [0, 1, 2, 3, 4, 5, 6],
  times: [{ sessionOrder: 1, startTime: '23:59', durationMinutes: 20 }],
})
const session = wird.getTodaySessions()[0]
wird.updateSettings({ theme: process.argv[3] === 'dark' ? 'dark' : 'light' })
user.database
  .prepare(
    `UPDATE reading_sessions SET postponed_until = ?,
     pre_session_widget_shown_at = NULL, pre_session_widget_dismissed_at = NULL
     WHERE id = ?`,
  )
  .run(
    new Date(
      Date.now()
        + (Number.isFinite(postponedSeconds) && postponedSeconds > 0 ? postponedSeconds : 55) * 1_000,
    ).toISOString(),
    session.id,
  )
if (process.argv[6] === 'in-progress') {
  wird.startSession(session.id)
}
console.log(session.id)
user.close()
quran.close()
