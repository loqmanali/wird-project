const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-readme-capture-'))
app.setPath('userData', path.join(temporaryDirectory, 'user-data'))

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

async function settle(window, milliseconds = 500) {
  await window.webContents.executeJavaScript(`
    document.fonts.ready.then(() => new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    ))
  `)
  window.webContents.invalidate()
  await wait(milliseconds)
}

async function capture(window, outputPath) {
  await settle(window)
  const image = await window.webContents.capturePage()
  fs.writeFileSync(outputPath, image.toPNG())
}

async function click(window, selector) {
  const clicked = await window.webContents.executeJavaScript(`
    (() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      if (!element) return false;
      element.click();
      return true;
    })()
  `)
  if (!clicked) throw new Error(`Could not find capture target: ${selector}`)
}

async function waitForSelector(window, selector, timeout = 6_000) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeout) {
    const found = await window.webContents.executeJavaScript(
      `Boolean(document.querySelector(${JSON.stringify(selector)}))`,
    )
    if (found) return
    await wait(120)
  }
  throw new Error(`Timed out waiting for capture target: ${selector}`)
}

function localDate(daysAgo) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() - daysAgo)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
    date.getDate(),
  ).padStart(2, '0')}`
}

function localTime(minutesFromNow) {
  const date = new Date(Date.now() + minutesFromNow * 60_000)
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

app.whenReady().then(async () => {
  const outputDirectory = path.resolve('artifacts/readme')
  fs.mkdirSync(outputDirectory, { recursive: true })

  const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
  const { MushafLayoutDatabase } = require('../electron/dist/database/mushaf-layout-database.js')
  const { UserDatabase } = require('../electron/dist/database/user-database.js')
  const { WirdService } = require('../electron/dist/services/wird-service.js')
  const { FocusModeService } = require('../electron/dist/services/focus-mode-service.js')
  const { registerWirdIpc } = require('../electron/dist/ipc/register-ipc.js')
  const { registerFocusModeIpc } = require('../electron/dist/ipc/focus-mode-ipc.js')
  const { registerMushafLayoutIpc } = require('../electron/dist/ipc/mushaf-layout-ipc.js')

  const quran = new QuranDatabase(path.resolve('resources/quran.db'))
  const mushaf = new MushafLayoutDatabase(path.resolve('resources/mushaf-layout.db'))
  const user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const wird = new WirdService(quran, user)
  let window = null

  try {
    const plan = wird.savePlan({
      startType: 'page',
      startPage: 100,
      sessionsPerDay: 3,
      repeatMode: 'daily',
      repeatDays: [0, 1, 2, 3, 4, 5, 6],
      times: [
        { sessionOrder: 1, startTime: localTime(45), durationMinutes: 20 },
        { sessionOrder: 2, startTime: localTime(180), durationMinutes: 15 },
        { sessionOrder: 3, startTime: localTime(360), durationMinutes: 25 },
      ],
    })
    wird.updateSettings({ theme: 'light' })

    const insertHistory = user.database.prepare(`
      INSERT INTO reading_sessions (
        plan_id, scheduled_date, scheduled_time, session_order, duration_minutes,
        started_at, active_seconds, completed_at,
        start_surah, start_ayah, start_page, start_global_ayah,
        end_surah, end_ayah, end_page, end_global_ayah, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    for (let day = 1; day <= 7; day += 1) {
      const date = localDate(day)
      const completed = day !== 4
      const seconds = completed ? 720 + day * 85 : 310
      const startedAt = `${date}T06:30:00.000Z`
      const completedAt = `${date}T06:30:${String(Math.min(59, Math.floor(seconds / 60))).padStart(2, '0')}.000Z`
      insertHistory.run(
        plan.id,
        date,
        '06:30',
        1,
        20,
        startedAt,
        seconds,
        completedAt,
        2,
        1,
        100 + day,
        600 + day * 10,
        2,
        10 + day,
        102 + day,
        609 + day * 10,
        completed ? 'completed' : 'ended_early',
      )
    }

    registerWirdIpc(wird)
    registerMushafLayoutIpc(mushaf)
    ipcMain.handle('wird:reminders:get-status', () => wird.getReminderStatus())
    ipcMain.handle('wird:reminders:postpone', (_event, id, until) => wird.postponeSession(id, until))
    ipcMain.handle('wird:reminders:test-notification', () => ({ success: true }))
    ipcMain.handle('wird:desktop:consume-pending-session', () => null)
    ipcMain.handle('wird:desktop:get-startup-enabled', () => false)
    ipcMain.handle('wird:desktop:set-startup-enabled', (_event, enabled) => Boolean(enabled))
    ipcMain.handle('wird:desktop:get-close-behavior', () => 'tray')
    ipcMain.handle('wird:desktop:set-close-behavior', (_event, behavior) => behavior)

    window = new BrowserWindow({
      width: 1500,
      height: 940,
      show: false,
      backgroundColor: '#0c2b24',
      webPreferences: {
        preload: path.join(__dirname, '..', 'electron', 'dist', 'preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        backgroundThrottling: false,
      },
    })
    const focus = new FocusModeService(() => window)
    registerFocusModeIpc(focus)

    await window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
    await settle(window, 700)
    await capture(window, path.join(outputDirectory, 'splash-screen.png'))

    await wait(4_300)
    await capture(window, path.join(outputDirectory, 'home.png'))

    await click(window, 'button[aria-label="المصحف"]')
    await waitForSelector(window, '.reader-layout')
    await wait(1_300)
    await capture(window, path.join(outputDirectory, 'reader.png'))

    await click(window, 'button[aria-label="الإعدادات"]')
    await waitForSelector(window, '.settings-view')
    await wait(900)
    await capture(window, path.join(outputDirectory, 'settings.png'))

    const editClicked = await window.webContents.executeJavaScript(`
      (() => {
        const button = [...document.querySelectorAll('button')]
          .find((item) => (item.textContent || '').includes('تعديل الخطة'));
        if (!button) return false;
        button.click();
        return true;
      })()
    `)
    if (!editClicked) throw new Error('Could not open the session setup page')
    await waitForSelector(window, '.pattern-bg')
    await wait(600)
    await capture(window, path.join(outputDirectory, 'session-setup.png'))

    window.destroy()
    console.log(`README screenshots saved to ${outputDirectory}`)
  } finally {
    if (window && !window.isDestroyed()) window.destroy()
    await wait(200)
    user.close()
    quran.close()
    mushaf.close()
    const resolvedTemp = path.resolve(temporaryDirectory)
    if (resolvedTemp.startsWith(path.resolve(os.tmpdir()) + path.sep)) {
      try {
        fs.rmSync(resolvedTemp, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })
      } catch (error) {
        console.warn(`Could not remove temporary capture directory: ${error.message}`)
      }
    }
    app.quit()
  }
}).catch((error) => {
  console.error(error)
  process.exitCode = 1
  app.quit()
})
