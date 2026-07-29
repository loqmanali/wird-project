import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const { WirdService } = require('../electron/dist/services/wird-service.js')

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

function setActiveSeconds(user, sessionId, seconds) {
  user.database
    .prepare(
      `UPDATE reading_sessions
       SET active_seconds = ?, active_started_at = NULL
       WHERE id = ?`,
    )
    .run(seconds, sessionId)
}

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-phase2-'))
const quranPath = path.join(projectRoot, 'resources', 'quran.db')
const userPath = path.join(temporaryDirectory, 'user.db')

let quran
let user
try {
  quran = new QuranDatabase(quranPath)
  user = new UserDatabase(userPath)
  let service = new WirdService(quran, user)

  assert(quran.getSurahs().length === 114, 'Surah query failed')
  assert(quran.getPage(1).length > 0, 'Page query failed')
  assert(quran.getAyah(1, 1)?.globalNumber === 1, 'Ayah query failed')

  service.savePlan({
    startType: 'quran',
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '06:00', durationMinutes: 15 }],
  })
  let sessions = service.getTodaySessions()
  assert(sessions.length === 1, 'One-session plan failed')
  const firstSession = service.startSession(Number(sessions[0].id))
  setActiveSeconds(user, Number(firstSession.id), 15 * 60)
  service.completeSession(Number(firstSession.id), 3)
  assert(service.getPlan().progress.currentGlobalAyah === 4, 'Next-ayah progress failed')

  const pageTwoStart = quran.getFirstAyahForPage(2)
  assert(pageTwoStart, 'Page 2 start was not found')
  service.savePlan({
    startType: 'page',
    startPage: 2,
    sessionsPerDay: 3,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [
      { sessionOrder: 1, startTime: '06:00', durationMinutes: 10 },
      { sessionOrder: 2, startTime: '13:00', durationMinutes: 30 },
      { sessionOrder: 3, startTime: '20:00', durationMinutes: 45 },
    ],
  })
  assert(
    service.getPlan().progress.currentGlobalAyah === pageTwoStart.globalNumber,
    'Page start mapping failed',
  )
  sessions = service.getTodaySessions()
  assert(sessions.length === 3, 'Three-session plan failed')
  const resumed = service.startSession(Number(sessions[0].id))
  assert(resumed.resumed === false, 'A fresh session must not be marked as resumed')
  service.saveSessionProgress(Number(resumed.id), pageTwoStart.globalNumber + 1)
  assert(
    service.startSession(Number(resumed.id)).resumed === true,
    'An in-progress session must be marked as resumed',
  )

  user.close()
  user = new UserDatabase(userPath)
  service = new WirdService(quran, user)
  sessions = service.getTodaySessions()
  const inProgress = sessions.find((session) => session.status === 'in_progress')
  assert(inProgress, 'In-progress session did not survive restart')
  setActiveSeconds(user, Number(inProgress.id), 10 * 60)
  service.completeSession(Number(inProgress.id), pageTwoStart.globalNumber + 2)
  assert(
    service.getPlan().progress.currentGlobalAyah === pageTwoStart.globalNumber + 3,
    'Completion did not advance to the next ayah',
  )

  service.updateSettings({ theme: 'dark', quranFontSize: 34, showAyahNumbers: false })
  assert(service.getSettings().quranFontSize === 34, 'Settings update failed')
  const statistics = service.getStatistics()
  assert(Number(statistics.completedSessions) >= 1, 'Statistics query failed')

  sessions = service.getTodaySessions()
  const earlyCandidate = sessions.find((session) => session.status === 'scheduled')
  assert(earlyCandidate, 'Early-finish candidate was not found')
  const earlySession = service.startSession(Number(earlyCandidate.id))
  setActiveSeconds(user, Number(earlySession.id), 60)
  const paused = service.pauseSession(Number(earlySession.id))
  assert(paused.status === 'paused', 'Pause did not persist the paused state')
  const resumedEarly = service.startSession(Number(earlySession.id))
  assert(resumedEarly.resumed === true, 'Paused session did not resume')
  setActiveSeconds(user, Number(earlySession.id), 120)
  const earlyResult = service.completeSession(
    Number(earlySession.id),
    pageTwoStart.globalNumber + 3,
  )
  assert(earlyResult.session.status === 'ended_early', 'Early session was marked completed')
  assert(Number(earlyResult.session.activeSeconds) === 120, 'Actual reading seconds were not kept')
  const statisticsAfterEarly = service.getStatistics()
  assert(
    Number(statisticsAfterEarly.totalMinutes) >= Number(statistics.totalMinutes) + 2,
    'Early session actual minutes were not included in statistics',
  )

  const ayahStart = quran.getAyah(2, 25)
  service.savePlan({
    startType: 'ayah',
    startSurah: 2,
    startAyah: 25,
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '08:00', durationMinutes: 20 }],
  })
  assert(
    service.getPlan().progress.currentGlobalAyah === ayahStart.globalNumber,
    'Surah and ayah start mapping failed',
  )

  service.savePlan({
    startType: 'ayah',
    startSurah: 114,
    startAyah: 6,
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '08:00', durationMinutes: 20 }],
  })
  sessions = service.getTodaySessions()
  const finalSession = service.startSession(Number(sessions[0].id))
  setActiveSeconds(user, Number(finalSession.id), 20 * 60)
  const finalResult = service.completeSession(Number(finalSession.id), 6236)
  assert(finalResult.reachedEnd === true, 'End-of-Quran handling failed')
  assert(service.getPlan().progress.currentGlobalAyah === 6236, 'End progress moved past Quran')

  service.resetPlan()
  assert(service.getPlan() === null, 'Plan reset failed')
  assert(service.getSettings().theme === 'dark', 'Plan reset removed settings')

  console.log('Phase 2 integration tests passed')
  console.log('')
  console.log('Quran read-only queries: passed')
  console.log('One-session plan: passed')
  console.log('Three-session plan with different durations: passed')
  console.log('Page and ayah start mapping: passed')
  console.log('Session resume and completion: passed')
  console.log('Pause, resume, and ended-early accounting: passed')
  console.log('Next-ayah progress: passed')
  console.log('Settings, statistics, and reset: passed')
  console.log('Persistence after database reopen: passed')
  console.log('End-of-Quran handling: passed')
} finally {
  user?.close()
  quran?.close()
  const resolvedTemp = path.resolve(temporaryDirectory)
  if (resolvedTemp.startsWith(path.resolve(os.tmpdir()) + path.sep)) {
    fs.rmSync(resolvedTemp, { recursive: true, force: true })
  }
}
