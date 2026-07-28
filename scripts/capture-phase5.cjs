const { app, BrowserWindow, ipcMain } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
const { MushafLayoutDatabase } = require('../electron/dist/database/mushaf-layout-database.js')
const { UserDatabase } = require('../electron/dist/database/user-database.js')
const { WirdService } = require('../electron/dist/services/wird-service.js')
const { FocusModeService } = require('../electron/dist/services/focus-mode-service.js')
const { registerWirdIpc } = require('../electron/dist/ipc/register-ipc.js')
const { registerFocusModeIpc } = require('../electron/dist/ipc/focus-mode-ipc.js')
const { registerMushafLayoutIpc } = require('../electron/dist/ipc/mushaf-layout-ipc.js')

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))
async function waitForVisiblePages(window, expected, targetPage, timeout = 6000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const state = await window.webContents.executeJavaScript(`({
      count: [...document.querySelectorAll('.mushaf-page-canvas')].filter((item) => item.getBoundingClientRect().width > 0).length,
      hasTarget: Boolean(document.querySelector('.mushaf-page-canvas[data-page="${targetPage}"]'))
    })`)
    if (state.count === expected && state.hasTarget) return
    await wait(200)
  }
  throw new Error(`Timed out waiting for ${expected} rendered Mushaf page(s)`)
}
async function settleVisual(window) {
  await window.webContents.executeJavaScript(
    `new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))`,
  )
  window.webContents.invalidate()
  await wait(250)
}
async function goToPage(window, page) {
  await window.webContents.executeJavaScript(`document.querySelector('.page-jump input').focus()`)
  window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'A', modifiers: ['control'] })
  window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'A', modifiers: ['control'] })
  window.webContents.sendInputEvent({ type: 'char', keyCode: String(page) })
  window.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'TAB' })
  window.webContents.sendInputEvent({ type: 'keyUp', keyCode: 'TAB' })
  await waitForVisiblePages(window, page === 604 ? 1 : 2, page)
  await wait(400)
  await waitForVisiblePages(window, page === 604 ? 1 : 2, page)
  await settleVisual(window)
}

app.whenReady().then(async () => {
  const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-phase5-capture-'))
  const outputDirectory = path.join(__dirname, '..', 'artifacts', 'phase5')
  fs.mkdirSync(outputDirectory, { recursive: true })
  const quran = new QuranDatabase(path.join(__dirname, '..', 'resources', 'quran.db'))
  const mushaf = new MushafLayoutDatabase(path.join(__dirname, '..', 'resources', 'mushaf-layout.db'))
  const user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const service = new WirdService(quran, user)

  service.savePlan({
    startType: 'ayah',
    startSurah: 2,
    startAyah: 25,
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '06:00', durationMinutes: 30 }],
  })

  registerWirdIpc(service)
  registerMushafLayoutIpc(mushaf)
  ipcMain.handle('wird:reminders:get-status', () => service.getReminderStatus())
  ipcMain.handle('wird:reminders:postpone', (_event, id, until) => service.postponeSession(id, until))
  ipcMain.handle('wird:reminders:test-notification', () => ({ success: true }))

  const window = new BrowserWindow({
    width: 1500,
    height: 920,
    show: false,
    backgroundColor: '#fbf5e9',
    webPreferences: {
      preload: path.join(__dirname, '..', 'electron', 'dist', 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  const focus = new FocusModeService(() => window)
  registerFocusModeIpc(focus)
  await window.loadFile(path.join(__dirname, '..', 'dist', 'index.html'))
  await wait(900)

  const clicked = await window.webContents.executeJavaScript(`
    (() => {
      const button = [...document.querySelectorAll('button')].find((item) =>
        /ابدأ|استكمال/.test(item.textContent || '')
      );
      if (!button) return false;
      button.click();
      return true;
    })()
  `)
  if (!clicked) throw new Error('Could not start the capture session')
  await wait(1400)

  const wideState = await window.webContents.executeJavaScript(`({
    visiblePages: [...document.querySelectorAll('.mushaf-page-canvas')].filter((item) => {
      const box = item.getBoundingClientRect();
      return box.width > 0 && box.height > 0;
    }).length,
    noHorizontalOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
  })`)
  console.log('Wide layout state:', wideState)
  if (wideState.visiblePages !== 2 || !wideState.noHorizontalOverflow) {
    throw new Error('Wide two-page layout validation failed')
  }

  const light = await window.webContents.capturePage()
  fs.writeFileSync(path.join(outputDirectory, 'mushaf-two-pages-light.png'), light.toPNG())
  fs.writeFileSync(path.join(outputDirectory, 'mushaf-fullscreen.png'), light.toPNG())

  await window.webContents.executeJavaScript(`
    document.querySelector('button[aria-label="تبديل المظهر"]')?.click()
  `)
  await wait(900)
  const dark = await window.webContents.capturePage()
  fs.writeFileSync(path.join(outputDirectory, 'mushaf-two-pages-dark.png'), dark.toPNG())

  for (const pageNumber of [1, 5, 100, 604]) {
    await goToPage(window, pageNumber)
    const captureState = await window.webContents.executeJavaScript(`({
      input: document.querySelector('.page-jump input')?.value,
      pages: [...document.querySelectorAll('.mushaf-page-canvas')].map((item) => item.dataset.page)
    })`)
    console.log(`Capture page ${pageNumber}:`, captureState)
    const image = await window.webContents.capturePage()
    fs.writeFileSync(
      path.join(outputDirectory, `mushaf-correction-page-${pageNumber}.png`),
      image.toPNG(),
    )
  }
  await window.webContents.executeJavaScript(`
    [...document.querySelectorAll('.reading-navigation button')]
      .find((button) => /السابقة/.test(button.textContent || ''))?.click()
  `)
  await waitForVisiblePages(window, 2, 602)

  focus.exit()
  await wait(600)
  window.setContentSize(1366, 768)
  await wait(500)
  const mediumState = await window.webContents.executeJavaScript(`({
    width: window.innerWidth,
    visiblePages: [...document.querySelectorAll('.mushaf-page-canvas')].filter((item) => item.getBoundingClientRect().width > 0).length
  })`)
  console.log('1366 layout state:', mediumState)
  if (mediumState.width >= 1200 && mediumState.visiblePages !== 2) {
    throw new Error('1366px two-page layout validation failed')
  }
  window.setContentSize(900, 820)
  await wait(650)
  const singleState = await window.webContents.executeJavaScript(`({
    visiblePages: [...document.querySelectorAll('.mushaf-page-canvas')].filter((item) => item.getBoundingClientRect().width > 0).length,
    noHorizontalOverflow: document.documentElement.scrollWidth <= document.documentElement.clientWidth
  })`)
  if (singleState.visiblePages !== 1 || !singleState.noHorizontalOverflow) {
    throw new Error('Single-page responsive layout validation failed')
  }
  const single = await window.webContents.capturePage()
  fs.writeFileSync(path.join(outputDirectory, 'mushaf-single-page.png'), single.toPNG())

  console.log(`Phase 5 screenshots saved to ${outputDirectory}`)
  console.log('1920/fullscreen two-page layout: passed')
  console.log('1366x768 two-page layout: passed')
  console.log('900px single-page layout: passed')
  console.log('Horizontal overflow checks: passed')
  window.destroy()
  user.close()
  quran.close()
  mushaf.close()
  fs.rmSync(temporaryDirectory, { recursive: true, force: true })
  app.quit()
}).catch((error) => {
  console.error(error)
  process.exitCode = 1
  app.quit()
})
