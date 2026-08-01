import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const { WirdService } = require('../electron/dist/services/wird-service.js')
const { MushafLayoutDatabase } = require('../electron/dist/database/mushaf-layout-database.js')

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-phase5-'))
let quran
let user
let mushaf
try {
  quran = new QuranDatabase(path.resolve('resources/quran.db'))
  mushaf = new MushafLayoutDatabase(path.resolve('resources/mushaf-layout.db'))
  user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const service = new WirdService(quran, user)

  const pages = service.getPages([1, 2])
  assert.equal(pages.length, 2)
  assert.equal(pages[0].page, 1)
  assert.equal(pages[1].page, 2)
  assert.ok(pages[0].ayahs.length > 0 && pages[1].ayahs.length > 0)
  assert.throws(() => service.getPages([1, 2, 3]))
  assert.throws(() => service.getPages([605]))

  service.savePlan({
    startType: 'ayah',
    startSurah: 2,
    startAyah: 25,
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '06:00', durationMinutes: 20 }],
  })
  const session = service.startSession(Number(service.getTodaySessions()[0].id))
  const state = service.saveReaderState(Number(session.id), {
    page: 6,
    selectedGlobalAyah: Number(session.startGlobalAyah) + 3,
    scrollPosition: 412.5,
  })
  assert.equal(state.page, 6)
  assert.equal(state.scrollPosition, 412.5)
  assert.throws(() =>
    service.saveReaderState(Number(session.id), {
      page: 5,
      selectedGlobalAyah: Number(session.startGlobalAyah) - 1,
      scrollPosition: 0,
    }),
  )

  user.close()
  user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const reopened = new WirdService(quran, user)
  assert.equal(reopened.getReaderState(Number(session.id)).page, 6)

  const mushafCss = fs.readFileSync('src/styles/mushaf-responsive.css', 'utf8')
  const exactCss = fs.readFileSync('src/styles/mushaf.css', 'utf8')
  const mushafLine = fs.readFileSync('src/components/mushaf/mushaf-line.tsx', 'utf8')
  const readerView = fs.readFileSync('src/components/reader-view.tsx', 'utf8')
  const toolbar = fs.readFileSync('src/components/mushaf/reading-toolbar.tsx', 'utf8')
  const pageFive = mushaf.getPageLayout(5)
  assert.equal(pageFive.lines.length, 15)
  assert.ok(pageFive.lines.some((line) => line.words.length > 0))
  assert.equal(mushaf.getPagesLayout([5, 6]).length, 2)
  assert.throws(() => mushaf.getPagesLayout([1, 2, 3]))
  assert.ok(
    !mushaf
      .getPageLayout(187)
      .lines.some((line) => line.lineType === 'bismillah' && line.surahNumber === 9),
  )
  assert.match(mushafCss, /max-width:\s*1199px/)
  assert.match(exactCss, /white-space:\s*nowrap/)
  assert.doesNotMatch(exactCss, /\.mushaf-line[\s\S]{0,200}flex-wrap:\s*wrap/)
  assert.match(mushafLine, /globalNumber < startGlobal/)
  assert.match(
    readerView,
    /activeSession\.endGlobalAyah\s*\?\?\s*activeSession\.startGlobalAyah/,
  )
  assert.match(readerView, /sessionDateLabel\(effectiveSessionDateKey\(availableSession\)\)/)
  assert.doesNotMatch(toolbar, /type="number"/)
  assert.match(toolbar, /ChevronLeft/)
  assert.match(readerView, /event\.key === 'ArrowLeft'/)
  assert.match(readerView, /event\.key === 'ArrowRight'/)
  assert.doesNotMatch(readerView, /if \(!activeSession\) return\s*\n\s*const onKeyDown/)
  assert.match(readerView, /target\.closest\('input, textarea, select/)
  assert.match(exactCss, /\.mushaf-nav-button/)
  assert.match(exactCss, /\.mushaf-page-canvas::before/)
  assert.match(exactCss, /padding:\s*2\.25cqw 1\.75cqw 2\.25cqw/)
  assert.match(readerView, /viewportHeight/)
  assert.match(readerView, /mushafStageRef/)
  assert.match(readerView, /settings\.quranFontSize\s*-\s*28/)
  assert.match(exactCss, /\.reading-toolbar\s*\{[^}]*z-index:\s*60/s)
  assert.match(readerView, /بدأ الموعد منذ/)

  console.log('Phase 5 integration tests passed')
  console.log('')
  console.log('Two-page ordered loading: passed')
  console.log('Page request validation: passed')
  console.log('Reader state persistence: passed')
  console.log('Pre-start ayah protection: passed')
  console.log('At-Tawbah basmala exclusion: passed')
  console.log('1200px responsive breakpoint: passed')
  console.log('QPC V2 fixed-line rendering contract: passed')
  console.log('Immediate fresh-session completion selection: passed')
  console.log('Next-session date details: passed')
  console.log('Button and keyboard page navigation: passed')
  console.log('Compact framed Mushaf page: passed')
  console.log('Visible due-session timer and page picker layering: passed')
} finally {
  user?.close()
  quran?.close()
  mushaf?.close()
  fs.rmSync(temporaryDirectory, { recursive: true, force: true })
}
