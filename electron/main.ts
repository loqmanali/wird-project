import { app, BrowserWindow, ipcMain, shell } from 'electron'
import path from 'node:path'
import { QuranDatabase } from './database/quran-database'
import { UserDatabase } from './database/user-database'
import { registerWirdIpc } from './ipc/register-ipc'
import { WirdService } from './services/wird-service'

let mainWindow: BrowserWindow | null = null
let quranDatabase: QuranDatabase | null = null
let userDatabase: UserDatabase | null = null

app.setName('Wird')
const hasSingleInstanceLock = app.requestSingleInstanceLock()

function getUserDatabasePath(): string {
  return path.join(app.getPath('userData'), 'user.db')
}

function getQuranDatabasePath(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'quran.db')
    : path.join(app.getAppPath(), 'resources', 'quran.db')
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

async function createMainWindow(): Promise<void> {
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
    mainWindow?.show()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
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
  app.on('second-instance', () => {
    if (!mainWindow) return
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.show()
    mainWindow.focus()
  })

  app.whenReady().then(async () => {
    app.setAppUserModelId('com.wird.desktop')

    ipcMain.handle('wird:get-app-version', () => app.getVersion())

    quranDatabase = new QuranDatabase(getQuranDatabasePath())
    userDatabase = new UserDatabase(getUserDatabasePath())
    registerWirdIpc(new WirdService(quranDatabase, userDatabase))

    await createMainWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        void createMainWindow()
      }
    })
  })

  app.on('window-all-closed', () => {
    app.quit()
  })

  app.on('will-quit', () => {
    quranDatabase?.close()
    userDatabase?.close()
    quranDatabase = null
    userDatabase = null
  })
}
