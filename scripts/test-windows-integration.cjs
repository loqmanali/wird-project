const { app, Notification, Tray, nativeImage } = require('electron')
const { execFile } = require('node:child_process')
const path = require('node:path')
const { promisify } = require('node:util')

const execFileAsync = promisify(execFile)
const { StartupService } = require('../electron/dist/services/startup-service.js')
const {
  WindowsTaskScheduler,
  WIRD_TASK_NAME,
} = require('../electron/dist/services/windows-task-scheduler.js')

app.whenReady().then(async () => {
  const startup = new StartupService()
  const originalStartup = startup.getEnabled()
  const packagedPath = path.join(__dirname, '..', 'release', 'win-unpacked', 'Wird.exe')
  const packagedStartupOptions = { path: packagedPath, args: [] }
  const originalPackagedStartup = app.getLoginItemSettings(packagedStartupOptions).openAtLogin
  const scheduler = new WindowsTaskScheduler()
  let tray

  let startupChanged = false
  try {
    const toggledStartup = startup.setEnabled(!originalStartup)
    startupChanged = toggledStartup !== originalStartup
    startup.setEnabled(originalStartup)
    if (!startupChanged) {
      app.setLoginItemSettings({
        ...packagedStartupOptions,
        openAtLogin: !originalPackagedStartup,
      })
      startupChanged =
        app.getLoginItemSettings(packagedStartupOptions).openAtLogin !== originalPackagedStartup
      app.setLoginItemSettings({
        ...packagedStartupOptions,
        openAtLogin: originalPackagedStartup,
      })
    }

    const iconPath = path.join(__dirname, '..', 'public', 'icon-light-32x32.png')
    tray = new Tray(nativeImage.createFromPath(iconPath))
    tray.setToolTip('وِرد — اختبار')
    if (tray.isDestroyed()) throw new Error('Tray creation failed')

    if (!Notification.isSupported()) throw new Error('Windows notifications are unavailable')
    const notification = new Notification({
      title: 'وِرد',
      body: 'اختبار إشعارات المرحلة الثالثة',
    })
    notification.show()

    await scheduler.schedule(999999, new Date(Date.now() + 5 * 60_000))
    const query = await execFileAsync(
      'schtasks.exe',
      ['/Query', '/TN', WIRD_TASK_NAME, '/FO', 'LIST'],
      { windowsHide: true },
    )
    if (!query.stdout.includes(WIRD_TASK_NAME)) {
      throw new Error('Scheduled task query failed')
    }

    console.log('Windows integration tests passed')
    console.log('')
    console.log('Native notification: passed')
    console.log('Tray creation: passed')
    console.log(
      startupChanged
        ? 'Login startup toggle and restore: passed'
        : 'Login startup API: invoked (effective state unavailable in development)',
    )
    console.log('Task Scheduler create and query: passed')
  } finally {
    await scheduler.remove()
    startup.setEnabled(originalStartup)
    app.setLoginItemSettings({
      ...packagedStartupOptions,
      openAtLogin: originalPackagedStartup,
    })
    tray?.destroy()
    setTimeout(() => app.quit(), 1200)
  }
}).catch((error) => {
  console.error(error)
  process.exitCode = 1
  app.quit()
})
