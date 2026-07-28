import { BrowserWindow } from 'electron'

export class FocusModeService {
  constructor(private readonly getWindow: () => BrowserWindow | null) {}

  enter(): boolean {
    const window = this.getWindow()
    if (!window || window.isDestroyed()) return false
    window.setFullScreen(true)
    return window.isFullScreen()
  }

  exit(): boolean {
    const window = this.getWindow()
    if (!window || window.isDestroyed()) return false
    window.setFullScreen(false)
    return window.isFullScreen()
  }

  getState(): boolean {
    const window = this.getWindow()
    return Boolean(window && !window.isDestroyed() && window.isFullScreen())
  }
}
