const { app } = require('electron')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

app.disableHardwareAcceleration()
app.commandLine.appendSwitch('disable-gpu')
app.commandLine.appendSwitch('disable-gpu-compositing')
const temporaryDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-phase6-capture-'))
app.setPath('userData', path.join(temporaryDirectory, 'user-data'))

async function waitForPaint(window) {
  await window.webContents.executeJavaScript(`
    document.fonts.ready.then(() => new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    ))
  `)
}

app.whenReady().then(async () => {
  const { QuranDatabase } = require('../electron/dist/database/quran-database.js')
  const { UserDatabase } = require('../electron/dist/database/user-database.js')
  const { WirdService } = require('../electron/dist/services/wird-service.js')
  const {
    PreSessionWidgetService,
  } = require('../electron/dist/services/pre-session-widget-service.js')
  const {
    registerPreSessionWidgetIpc,
  } = require('../electron/dist/ipc/pre-session-widget-ipc.js')

  const quran = new QuranDatabase(path.resolve('resources/quran.db'))
  const user = new UserDatabase(path.join(temporaryDirectory, 'user.db'))
  const wird = new WirdService(quran, user)
  wird.savePlan({
    startType: 'quran',
    sessionsPerDay: 1,
    repeatMode: 'daily',
    repeatDays: [0, 1, 2, 3, 4, 5, 6],
    times: [{ sessionOrder: 1, startTime: '23:59', durationMinutes: 20 }],
  })
  const session = wird.getTodaySessions()[0]
  const arm = () => {
    user.database
      .prepare(
        `UPDATE reading_sessions SET postponed_until = ?,
         pre_session_widget_shown_at = NULL, pre_session_widget_dismissed_at = NULL
         WHERE id = ?`,
      )
      .run(new Date(Date.now() + 55_000).toISOString(), session.id)
  }
  arm()

  const widget = new PreSessionWidgetService(wird, () => undefined)
  registerPreSessionWidgetIpc(widget, {
    postpone: (sessionId, until) => wird.postponeSession(sessionId, until),
  })
  const artifacts = path.resolve('artifacts/phase6')
  fs.mkdirSync(artifacts, { recursive: true })

  await widget.show(session.id)
  let window = widget.window
  await waitForPaint(window)
  fs.writeFileSync(
    path.join(artifacts, 'pre-session-widget-light.png'),
    (await window.webContents.capturePage()).toPNG(),
  )

  widget.closeWindow()
  wird.updateSettings({ theme: 'dark' })
  arm()
  await widget.show(session.id)
  window = widget.window
  await waitForPaint(window)
  fs.writeFileSync(
    path.join(artifacts, 'pre-session-widget-dark.png'),
    (await window.webContents.capturePage()).toPNG(),
  )

  widget.closeWindow()
  user.close()
  quran.close()
  fs.rmSync(temporaryDirectory, { recursive: true, force: true })
  app.quit()
}).catch((error) => {
  console.error(error)
  app.exit(1)
})
