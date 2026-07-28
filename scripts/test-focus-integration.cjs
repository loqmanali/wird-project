const { app, BrowserWindow } = require('electron')
const { FocusModeService } = require('../electron/dist/services/focus-mode-service.js')

app.whenReady().then(async () => {
  const window = new BrowserWindow({ width: 900, height: 650, show: false })
  await window.loadURL('data:text/html,<main dir="rtl">Wird focus integration test</main>')
  const focus = new FocusModeService(() => window)

  focus.enter()
  await new Promise((resolve) => setTimeout(resolve, 500))
  if (!focus.getState()) throw new Error('Fullscreen did not activate')

  focus.exit()
  await new Promise((resolve) => setTimeout(resolve, 500))
  if (focus.getState()) throw new Error('Fullscreen did not exit')

  console.log('Electron fullscreen integration: passed')
  window.destroy()
  app.quit()
}).catch((error) => {
  console.error(error)
  process.exitCode = 1
  app.quit()
})
