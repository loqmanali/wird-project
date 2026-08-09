import { app, BrowserWindow, dialog, ipcMain, Notification, powerMonitor, shell } from 'electron'
import path from 'node:path'
import fs from 'node:fs'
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
import { createSessionTaskScheduler } from './services/session-task-scheduler'
import { FocusModeService } from './services/focus-mode-service'
import { registerFocusModeIpc } from './ipc/focus-mode-ipc'
import { registerMushafLayoutIpc } from './ipc/mushaf-layout-ipc'
import { PreSessionWidgetService } from './services/pre-session-widget-service'
import { registerPreSessionWidgetIpc } from './ipc/pre-session-widget-ipc'
import { SpiritualAudioService } from './services/spiritual-audio-service'
import { registerSpiritualAudioIpc } from './ipc/spiritual-audio-ipc'
import { registerBackupIpc } from './ipc/backup-ipc'
import { BackupService } from './services/backup-service'
import { SmartInsightsService } from './services/smart-insights-service'
import { registerInsightsIpc } from './ipc/insights-ipc'
import { TafsirService, resolveTafsirDirectory } from './services/tafsir-service'
import { registerTafsirIpc } from './ipc/tafsir-ipc'
import { applyMacApplicationMenu } from './menu/mac-application-menu'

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
let spiritualAudioService: SpiritualAudioService | null = null
let tafsirService: TafsirService | null = null
let coreIpcReady = false
let showMainAfterInitialization = false
let pendingPreSessionId: number | null = null
let resolveCoreIpcReady: (() => void) | null = null
let rejectCoreIpcReady: ((reason?: unknown) => void) | null = null
const coreIpcReadyPromise = new Promise<void>((resolve, reject) => {
  resolveCoreIpcReady = resolve
  rejectCoreIpcReady = reject
})
void coreIpcReadyPromise.catch(() => {})

ipcMain.handle('wird:app:when-ready', () => coreIpcReadyPromise)
ipcMain.handle('wird:get-app-version', () => app.getVersion())
ipcMain.handle('wird:desktop:consume-pending-session', () => {
  const sessionId = pendingSessionId
  pendingSessionId = null
  return sessionId
})

function broadcastStatusChanged(): void {
  trayService?.refresh()
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('wird:status-changed')
  }
}

function synchronizeActiveSessionTiming(isWindowActive: boolean): void {
  const shouldRun = Boolean(
    isWindowActive &&
      mainWindow &&
      !mainWindow.isDestroyed() &&
      mainWindow.isVisible() &&
      !mainWindow.isMinimized() &&
      mainWindow.isFocused(),
  )
  const session = shouldRun
    ? wirdService?.resumeActiveSessionTiming()
    : wirdService?.suspendActiveSessionTiming()
  if (
    session &&
    mainWindow &&
    !mainWindow.isDestroyed() &&
    !mainWindow.webContents.isDestroyed()
  ) {
    mainWindow.webContents.send('wird:session:timing-changed', session)
  }
}

const appUserModelId = app.isPackaged ? 'com.wird.desktop' : 'com.wird.desktop.dev'

app.setName('Wird')
if (process.platform === 'win32') {
  app.setAppUserModelId(appUserModelId)
}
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

function getTafsirDirectoryPath(): string {
  return resolveTafsirDirectory({
    isPackaged: app.isPackaged,
    resourcesPath: process.resourcesPath,
    appPath: app.getAppPath(),
  })
}

function getTrayIconPath(): string {
  // macOS menu bar wants a monochrome template image; Windows keeps the colour icon.
  const fileName = process.platform === 'darwin' ? 'trayTemplate.png' : 'favicon-32x32.png'
  return app.isPackaged
    ? path.join(app.getAppPath(), 'dist', fileName)
    : path.join(app.getAppPath(), 'public', fileName)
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

function attractAttention(): void {
  // flashFrame is a no-op on macOS; the dock bounce is the platform equivalent.
  if (process.platform === 'darwin') app.dock?.bounce('informational')
  else mainWindow?.flashFrame(true)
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
  spiritualAudioService?.stop()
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
    icon: app.isPackaged
      ? path.join(app.getAppPath(), 'dist', 'favicon.ico')
      : path.join(app.getAppPath(), 'public', 'favicon.ico'),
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
    if (showOnReady) {
      mainWindow?.maximize()
      mainWindow?.show()
    }
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  mainWindow.on('focus', () => synchronizeActiveSessionTiming(true))
  mainWindow.on('blur', () => synchronizeActiveSessionTiming(false))
  mainWindow.on('minimize', () => synchronizeActiveSessionTiming(false))
  mainWindow.on('hide', () => synchronizeActiveSessionTiming(false))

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
    if (input.key === 'F11') {
      event.preventDefault()
      if (focusModeService?.getState()) mainWindow?.setFullScreen(true)
      return
    }
    if (input.key === 'Escape' && focusModeService?.getState()) {
      event.preventDefault()
      mainWindow?.webContents.send('wird:focus:leave-requested')
    }
  })

  mainWindow.webContents.on('did-finish-load', () => {
    spiritualAudioService?.play('app-open', 'app-open', mainWindow?.webContents)
    if (pendingSessionId !== null) {
      mainWindow?.webContents.send('wird:open-session', pendingSessionId)
    }
    if (pendingFocusPreview) {
      focusModeService?.enter()
      pendingFocusPreview = false
    }
    const capturePath = process.env.WIRD_MAIN_CAPTURE_PATH
    if (capturePath && path.isAbsolute(capturePath)) {
      mainWindow?.setSize(1600, 1000)
      if (process.env.WIRD_CAPTURE_OPEN_PAGE_PICKER === '1') {
        setTimeout(() => {
          void mainWindow?.webContents.executeJavaScript(
            "document.querySelector('.page-number-button')?.click()",
          )
        }, 1_200)
      }
      if (process.env.WIRD_CAPTURE_START_SESSION === '1') {
        void mainWindow?.webContents.executeJavaScript(`
          new Promise((resolve) => {
            let attempts = 0;
            const timer = setInterval(() => {
              const button = document.querySelector('.session-status-actions button');
              attempts += 1;
              if (button) {
                clearInterval(timer);
                button.click();
                resolve(true);
              } else if (attempts >= 30) {
                clearInterval(timer);
                resolve(false);
              }
            }, 200);
          })
        `)
      }
      setTimeout(() => {
        void mainWindow?.webContents
          .capturePage()
          .then((image) => {
            if (!image) return
            fs.mkdirSync(path.dirname(capturePath), { recursive: true })
            fs.writeFileSync(capturePath, image.toPNG())
            app.quit()
          })
      }, process.env.WIRD_CAPTURE_START_SESSION === '1' ? 5_000 : 2_500)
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
    const sessionId = commandLineSessionId(argv)

    if (!coreIpcReady) {
      if (preSessionId) pendingPreSessionId = preSessionId
      else if (sessionId) pendingSessionId = sessionId
      else showMainAfterInitialization = true
      return
    }

    if (preSessionId) {
      void preSessionWidgetService?.checkNow(preSessionId)
      return
    }
    if (sessionId) openScheduledSession(sessionId)
    else {
      showMainWindow()
      attractAttention()
      if (Notification.isSupported()) {
        new Notification({
          title: 'وِرد يعمل بالفعل',
          body: 'تم إظهار نافذة البرنامج المفتوحة.',
          silent: true,
        }).show()
      }
    }
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId(appUserModelId)
    applyMacApplicationMenu()

    quranDatabase = new QuranDatabase(getQuranDatabasePath())
    mushafLayoutDatabase = new MushafLayoutDatabase(getMushafLayoutDatabasePath())
    userDatabase = new UserDatabase(getUserDatabasePath())
    wirdService = new WirdService(quranDatabase, userDatabase)
    tafsirService = new TafsirService(
      getTafsirDirectoryPath(),
      quranDatabase,
      () => wirdService?.getSettings().selectedTafsirId ?? 'saadi',
      (tafsirId) => { wirdService?.updateSettings({ selectedTafsirId: tafsirId }) },
    )
    registerTafsirIpc(tafsirService)
    spiritualAudioService = new SpiritualAudioService(wirdService)
    registerSpiritualAudioIpc(spiritualAudioService)
    const taskScheduler = createSessionTaskScheduler()
    const startupService = new StartupService()
    reminderService = new ReminderService(
      wirdService,
      taskScheduler,
      openScheduledSession,
      broadcastStatusChanged,
      (sessionId) => {
        spiritualAudioService?.play('notification', `notification:${sessionId}`)
      },
    )

    registerWirdIpc(
      wirdService,
      async () => {
        await reminderService?.rescheduleTask()
        broadcastStatusChanged()
      },
      (sessionId) => {
        preSessionWidgetService?.closeForSession(sessionId)
        void reminderService?.rescheduleTask()
        trayService?.refresh()
      },
      (settings) => {
        if (!settings.spiritualAudioEnabled) spiritualAudioService?.stop()
      },
    )
    registerMushafLayoutIpc(mushafLayoutDatabase)
    registerReminderIpc(wirdService, reminderService, openScheduledSession)
    registerDesktopSettingsIpc(wirdService, startupService)
    preSessionWidgetService = new PreSessionWidgetService(
      wirdService,
      openPreSessionPreview,
      spiritualAudioService,
    )
    registerPreSessionWidgetIpc(preSessionWidgetService, reminderService)

    const backupService = new BackupService({
      databasePath: getUserDatabasePath(),
      getDatabase: () => {
        if (!userDatabase) throw new Error('User database is unavailable')
        return userDatabase
      },
      getWindow: () => mainWindow,
      pauseServices: () => {
        synchronizeActiveSessionTiming(false)
        reminderService?.stop()
        preSessionWidgetService?.stop()
        spiritualAudioService?.stop()
      },
      afterDatabaseOpen: async () => {
        wirdService?.ensureUpcomingSessions()
        await reminderService?.rescheduleTask()
        trayService?.refresh()
        broadcastStatusChanged()
      },
      resumeServicesAfterFailure: async () => {
        await reminderService?.start()
        preSessionWidgetService?.start()
        trayService?.refresh()
        broadcastStatusChanged()
      },
      scheduleRestart: () => {
        setTimeout(() => {
          isQuitting = true
          app.relaunch()
          app.quit()
        }, 700)
      },
    })
    registerBackupIpc(backupService)

    const insightsService = new SmartInsightsService(
      () => {
        if (!userDatabase) throw new Error('User database is unavailable')
        return userDatabase
      },
      async () => {
        await reminderService?.rescheduleTask()
        trayService?.refresh()
        broadcastStatusChanged()
      },
    )
    registerInsightsIpc(insightsService)

    focusModeService = new FocusModeService(() => mainWindow)
    registerFocusModeIpc(focusModeService)
    coreIpcReady = true
    resolveCoreIpcReady?.()
    resolveCoreIpcReady = null
    rejectCoreIpcReady = null

    const requestedPreSessionId = commandLinePreSessionId()
    if (!requestedPreSessionId || showMainAfterInitialization) await createMainWindow()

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
      synchronizeActiveSessionTiming(true)
    })
    powerMonitor.on('suspend', () => synchronizeActiveSessionTiming(false))
    powerMonitor.on('lock-screen', () => synchronizeActiveSessionTiming(false))
    powerMonitor.on('unlock-screen', () => synchronizeActiveSessionTiming(true))

    const preSessionId = requestedPreSessionId ?? pendingPreSessionId
    pendingPreSessionId = null
    if (preSessionId) await preSessionWidgetService.checkNow(preSessionId)
    const requestedSessionId = commandLineSessionId() ?? pendingSessionId
    if (requestedSessionId) openScheduledSession(requestedSessionId)
    if (showMainAfterInitialization) {
      showMainAfterInitialization = false
      showMainWindow()
      attractAttention()
    }

    app.on('activate', () => {
      // The default close behaviour hides the window instead of destroying it, so the
      // window count stays at one and the dock icon would otherwise do nothing.
      showMainWindow()
    })
  }).catch((error) => {
    rejectCoreIpcReady?.(error)
    rejectCoreIpcReady = null
    resolveCoreIpcReady = null
    console.error('Failed to initialize Wird', error)
    dialog.showErrorBox(
      'تعذّر تشغيل وِرد',
      'تعذّر الوصول إلى ملفات التطبيق المطلوبة. أعد تثبيت أحدث إصدار، وإن استمرت المشكلة تواصل مع فريق المشروع.',
    )
    app.quit()
  })

  app.on('window-all-closed', () => {
    if (isQuitting || wirdService?.getSettings().closeBehavior === 'quit') app.quit()
  })

  app.on('before-quit', () => {
    synchronizeActiveSessionTiming(false)
    isQuitting = true
  })

  app.on('will-quit', () => {
    reminderService?.stop()
    preSessionWidgetService?.stop()
    spiritualAudioService?.stop()
    trayService?.destroy()
    quranDatabase?.close()
    mushafLayoutDatabase?.close()
    tafsirService?.close()
    userDatabase?.close()
    reminderService = null
    trayService = null
    wirdService = null
    quranDatabase = null
    mushafLayoutDatabase = null
    tafsirService = null
    userDatabase = null
    focusModeService = null
    preSessionWidgetService = null
    spiritualAudioService = null
  })
}
