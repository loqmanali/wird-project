import { BrowserWindow, type WebContents } from 'electron'
import type { WirdService } from './wird-service'

export const SPIRITUAL_SOUNDS = [
  'app-open',
  'pre-session',
  'notification',
  'session-start',
  'session-completed',
  'close-app',
] as const

export type SpiritualSound = (typeof SPIRITUAL_SOUNDS)[number]

function isSpiritualSound(value: unknown): value is SpiritualSound {
  return typeof value === 'string' && SPIRITUAL_SOUNDS.includes(value as SpiritualSound)
}

export class SpiritualAudioService {
  private readonly playedEvents = new Set<string>()

  constructor(private readonly wird: WirdService) {}

  play(soundValue: unknown, eventIdValue: unknown, target?: WebContents): boolean {
    if (!this.wird.getSettings().spiritualAudioEnabled) return false
    if (!isSpiritualSound(soundValue)) throw new Error('Invalid spiritual sound')
    if (typeof eventIdValue !== 'string' || eventIdValue.length === 0 || eventIdValue.length > 160) {
      throw new Error('Invalid spiritual audio event')
    }
    if (this.playedEvents.has(eventIdValue)) return false

    const destination = target && !target.isDestroyed() ? target : this.mainWebContents()
    if (!destination) return false

    this.playedEvents.add(eventIdValue)
    this.stop()
    destination.send('wird:audio:command', {
      action: 'play',
      sound: soundValue,
      eventId: eventIdValue,
    })
    return true
  }

  stop(): void {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.isDestroyed() && !window.webContents.isDestroyed()) {
        window.webContents.send('wird:audio:command', { action: 'stop' })
      }
    }
  }

  private mainWebContents(): WebContents | null {
    const window = BrowserWindow.getAllWindows().find(
      (candidate) =>
        !candidate.isDestroyed() &&
        !new URL(candidate.webContents.getURL()).searchParams.has('preSessionWidget'),
    )
    return window?.webContents ?? null
  }
}
