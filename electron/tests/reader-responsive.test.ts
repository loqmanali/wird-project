import assert from 'node:assert/strict'
import fs from 'node:fs'
import test from 'node:test'
import {
  resolveReaderLayout,
  resolveReaderSidebarMode,
} from '../shared/reader-layout'
import {
  formatWindowsTaskSchedule,
  parseLocalDateTime,
  sessionEffectiveDate,
} from '../shared/session-time'

const TARGETS = [
  [1920, 1080],
  [1600, 900],
  [1440, 900],
  [1366, 768],
  [1280, 720],
  [1024, 768],
  [900, 700],
] as const

test('reader layout never exceeds its measured workspace at target sizes', () => {
  for (const [windowWidth, windowHeight] of TARGETS) {
    const sidebar = resolveReaderSidebarMode(windowWidth)
    const sidebarWidth = sidebar === 'full' ? 212 : sidebar === 'rail' ? 72 : 0
    const workspaceWidth = windowWidth - sidebarWidth - 32
    const workspaceHeight = windowHeight - 176
    const result = resolveReaderLayout({
      workspaceWidth,
      workspaceHeight,
      pageMode: 'auto',
      fitMode: 'height',
      zoom: 100,
    })
    assert.ok(result.width <= workspaceWidth, `${windowWidth}x${windowHeight} overflowed`)
    assert.ok(result.height <= Math.max(320, workspaceHeight))
    if (result.pageCount === 2) assert.ok(result.pageWidth >= 390)
  }
})

test('manual page modes and custom zoom keep horizontal bounds', () => {
  const single = resolveReaderLayout({ workspaceWidth: 820, workspaceHeight: 560, pageMode: 'single', fitMode: 'custom', zoom: 160 })
  const spread = resolveReaderLayout({ workspaceWidth: 1180, workspaceHeight: 540, pageMode: 'spread', fitMode: 'width', zoom: 100 })
  const narrow = resolveReaderLayout({ workspaceWidth: 620, workspaceHeight: 700, pageMode: 'spread', fitMode: 'height', zoom: 100 })
  assert.equal(single.pageCount, 1)
  assert.equal(spread.pageCount, 2)
  assert.equal(narrow.pageCount, 1)
  assert.ok(single.width <= 820)
  assert.ok(spread.width <= 1180)
})

test('reader CSS owns a zero-min-width workspace without viewport-width sizing', () => {
  const css = fs.readFileSync('src/styles/reader-responsive-v2.css', 'utf8')
  assert.match(css, /min-width:\s*0/)
  assert.match(css, /grid-template:/)
  assert.doesNotMatch(css, /\.reader-workspace[^}]*100vw/s)
  assert.match(css, /overflow-x:\s*(clip|hidden)/)
})

test('local session clock preserves AM, PM, noon, midnight and 23:30', () => {
  for (const [time, hour, minute] of [
    ['10:00', 10, 0],
    ['22:00', 22, 0],
    ['00:00', 0, 0],
    ['12:00', 12, 0],
    ['23:30', 23, 30],
  ] as const) {
    const value = parseLocalDateTime('2026-08-04', time)
    assert.equal(value.getHours(), hour)
    assert.equal(value.getMinutes(), minute)
  }
})

test('next-day and postponed sessions retain their intended instant', () => {
  const nextDay = sessionEffectiveDate({ scheduledDate: '2026-08-05', scheduledTime: '00:00' })
  assert.equal(nextDay.getDate(), 5)
  assert.equal(nextDay.getHours(), 0)
  const postponed = new Date(2026, 7, 5, 1, 15).toISOString()
  assert.equal(sessionEffectiveDate({ scheduledDate: '2026-08-04', scheduledTime: '22:00', postponedUntil: postponed }).getTime(), new Date(postponed).getTime())
})

test('Windows scheduler formatting uses the same local 24-hour values', () => {
  const value = new Date(2026, 7, 4, 23, 30)
  assert.deepEqual(formatWindowsTaskSchedule(value), { date: '08/04/2026', time: '23:30' })
})
