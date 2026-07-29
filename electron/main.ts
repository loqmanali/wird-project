import { app, BrowserWindow, ipcMain, powerMonitor, shell } from 'electron'
import path from 'node:path'
import { QuranDatabase } from './database/quran-database'
import { MushafLayoutDatabase } from './database/mushaf-layout-database'
import { UserDatabase } from './database/user-database'
import { registerWirdIpc } from './ipc/register-ipc'
import { registerReminderIpc } from './ipc/reminder-ipc'
import { registerDesktopSettingsIpc } from './ipc/desktop-settings-ipc'
import { WirdService } from './services/wird-service'
import { ReminderService } from './services/reminder-service'
import { StartupService } from './services/startup-service'
import { TrayService } from './services/tray-service'
import { WindowsTaskScheduler } from './services/windows-task-scheduler'
import { FocusModeService } from './services/focus-mode-service'
import { registerFocusModeIpc } from './ipc/focus-mode-ipc'
import { registerMushafLayoutIpc } from './ipc/mushaf-layout-ipc'
import { PreSessionWidgetService } from './services/pre-session-widget-service'
import { registerPreSessionWidgetIpc } from './ipc/pre-session-widget-ipc'

let mainWindow: BrowserWindow | null = null
let quranDatabase: QuranDatabase | null = null
let mushafLayoutDatabase: MushafLayoutDatabase | null = null
let userDatabase: UserDatabase | null = null
let wirdService: WirdService | null = null
let reminderService: ReminderService | null = null
let trayService: TrayService | null = null
let isQuitting = false
let pendingSessionId: number | null = null
let focusModeService: FocusModeService | null = null
let preSessionWidgetService: PreSessionWidgetService | null = null
let pendingFocusPreview = false

function broadcastStatusChanged(): void {
  trayService?.refresh()
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('wird:status-changed')
  }
}

app.setName('Wird')
const isolatedTestUserData = process.env.WIRD_TEST_USER_DATA
if (isolatedTestUserData && path.isAbsolute(isolatedTestUserData)) {
  app.setPath('userData', isolatedTestUserData)
}
const hasSingleInstanceLock = app.requestSingleInstanceLock()

function getUserDatabasePath(): string {
  return path.join(app.getPath('userData'), 'user.db')
}

function getQuranDatabasePath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'quran.db')
    : path.join(app.getAppPath(), 'resources', 'quran.db')
}

function getMushafLayoutDatabasePath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'mushaf-layout.db')
    : path.join(app.getAppPath(), 'resources', 'mushaf-layout.db')
}

function getTrayIconPath(): string {
  return app.isPackaged
    ? path.join(app.getAppPath(), 'dist', 'icon-light-32x32.png')
    : path.join(app.getAppPath(), 'public', 'icon-light-32x32.png')
}

function commandLineSessionId(argv = process.argv): number | null {
  const argument = argv.find((value) => value.startsWith('--open-session='))
  if (!argument) return null
  const value = Number(argument.slice('--open-session='.length))
  return Number.isSafeInteger(value) && value > 0 ? value : null
}

function commandLinePreSessionId(argv = process.argv): number | null {
  const argument = argv.find((value) => value.startsWith('--pre-session='))
  if (!argument) return null
  const value = Number(argument.slice('--pre-session='.length))
  return Number.isSafeInteger(value) && value > 0 ? value : null
}

function showMainWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) {
    void createMainWindow().then(showMainWindow)
    return
  }
  if (mainWindow.isMinimized()) mainWindow.restore()
  mainWindow.show()
  mainWindow.focus()
}

function openPreSessionPreview(sessionId: number): void {
  pendingFocusPreview = true
  openScheduledSession(sessionId)
  if (mainWindow && !mainWindow.webContents.isLoading()) {
    focusModeService?.enter()
    pendingFocusPreview = false
  }
}

function openScheduledSession(sessionId: number): void {
  if (!Number.isSafeInteger(sessionId) || sessionId < 1) return
  try {
    wirdService?.openScheduledSession(sessionId)
  } catch {
    return
  }
  pendingSessionId = sessionId
  const needsWindowCreation = !mainWindow || mainWindow.isDestroyed()
  showMainWindow()
  if (!needsWindowCreation && mainWindow && !mainWindow.webContents.isLoading()) {
    mainWindow.webContents.send('wird:open-session', sessionId)
    pendingSessionId = null
  }
}

function openExternalHttps(targetUrl: string): void {
  try {
    const url = new URL(targetUrl)
    if (url.protocol === 'https:') {
      void shell.openExternal(url.toString())
    }
  } catch {
    // Ignore malformed or unsupported URLs.
  }
}

function protectNavigation(window: BrowserWindow): void {
  window.webContents.setWindowOpenHandler(({ url }) => {
    openExternalHttps(url)
    return { action: 'deny' }
  })

  window.webContents.on('will-navigate', (event, url) => {
    if (url === window.webContents.getURL()) return
    event.preventDefault()
    openExternalHttps(url)
  })

  window.webContents.on('will-attach-webview', (event) => {
    event.preventDefault()
  })
}

async function createMainWindow(showOnReady = true): Promise<void> {
  if (mainWindow && !mainWindow.isDestroyed()) return
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 900,
    minHeight: 640,
    show: false,
    backgroundColor: '#1e2023',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })

  protectNavigation(mainWindow)

  mainWindow.once('ready-to-show', () => {
    if (showOnReady) mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.on('close', (event) => {
    if (isQuitting) return
    if (focusModeService?.getState()) {
      event.preventDefault()
      mainWindow?.webContents.send('wird:focus:leave-requested')
      return
    }
    if (wirdService?.getSettings().closeBehavior === 'quit') return
    event.preventDefault()
    mainWindow?.hide()
  })

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'Escape' && focusModeService?.getState()) {
      event.preventDefault()
      mainWindow?.webContents.send('wird:focus:leave-requested')
    }
  })

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingSessionId !== null) {
      mainWindow?.webContents.send('wird:open-session', pendingSessionId)
    }
    if (pendingFocusPreview) {
      focusModeService?.enter()
      pendingFocusPreview = false
    }
  })

  const devServerUrl = process.env.VITE_DEV_SERVER_URL
  if (devServerUrl) {
    await mainWindow.loadURL(devServerUrl)
  } else {
    await mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'))
  }
}

if (!hasSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', (_event, argv) => {
    const preSessionId = commandLinePreSessionId(argv)
    if (preSessionId) {
      void preSessionWidgetService?.checkNow(preSessionId)
      return
    }
    const sessionId = commandLineSessionId(argv)
    if (sessionId) openScheduledSession(sessionId)
    else showMainWindow()
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.wird.desktop')

    ipcMain.handle('wird:get-app-version', () => app.getVersion())
    ipcMain.handle('wird:desktop:consume-pending-session', () => {
      const sessionId = pendingSessionId
      pendingSessionId = null
      return sessionId
    })

    quranDatabase = new QuranDatabase(getQuranDatabasePath())
    mushafLayoutDatabase = new MushafLayoutDatabase(getMushafLayoutDatabasePath())
    userDatabase = new UserDatabase(getUserDatabasePath())
    wirdService = new WirdService(quranDatabase, userDatabase)
    const taskScheduler = new WindowsTaskScheduler()
    const startupService = new StartupService()
    reminderService = new ReminderService(
      wirdService,
      taskScheduler,
      openScheduledSession,
      broadcastStatusChanged,
    )

    registerWirdIpc(
      wirdService,
      () => {
        void reminderService?.rescheduleTask()
        broadcastStatusChanged()
      },
      (sessionId) => preSessionWidgetService?.closeForSession(sessionId),
    )
    registerMushafLayoutIpc(mushafLayoutDatabase)
    registerReminderIpc(wirdService, reminderService, openScheduledSession)
    registerDesktopSettingsIpc(wirdService, startupService)
    preSessionWidgetService = new PreSessionWidgetService(wirdService, openPreSessionPreview)
    registerPreSessionWidgetIpc(preSessionWidgetService, reminderService)

    const requestedPreSessionId = commandLinePreSessionId()
    if (!requestedPreSessionId) await createMainWindow()
    focusModeService = new FocusModeService(() => mainWindow)
    registerFocusModeIpc(focusModeService)

    trayService = new TrayService(
      getTrayIconPath(),
      wirdService,
      showMainWindow,
      () => mainWindow?.hide(),
      openScheduledSession,
      () => {
        isQuitting = true
        app.quit()
      },
    )
    trayService.create()
    await reminderService.start()
    preSessionWidgetService.start()
    powerMonitor.on('resume', () => {
      void reminderService?.checkNow()
      void preSessionWidgetService?.checkNow()
    })

    if (requestedPreSessionId) await preSessionWidgetService.checkNow(requestedPreSessionId)
    const requestedSessionId = commandLineSessionId()
    if (requestedSessionId) openScheduledSession(requestedSessionId)

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void createMainWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    if (isQuitting || wirdService?.getSettings().closeBehavior === 'quit') app.quit()
  })

  app.on('before-quit', () => {
    isQuitting = true
  })

  app.on('will-quit', () => {
    reminderService?.stop()
    preSessionWidgetService?.stop()
    trayService?.destroy()
    quranDatabase?.close()
    mushafLayoutDatabase?.close()
    userDatabase?.close()
    reminderService = null
    trayService = null
    wirdService = null
    quranDatabase = null
    mushafLayoutDatabase = null
    userDatabase = null
    focusModeService = null
    preSessionWidgetService = null
  })
}
