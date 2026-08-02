import type { SpiritualAudioCommand, SpiritualSound } from '@/lib/wird-types'

const SOUND_PATHS: Record<SpiritualSound, string> = {
  'app-open': 'sounds/app-open.mp3',
  'pre-session': 'sounds/pre-session.mp3',
  notification: 'sounds/notification.mp3',
  'session-start': 'sounds/session-start.mp3',
  'session-completed': 'sounds/session-completed.mp3',
  'close-app': 'sounds/close-app.mp3',
}

class AudioManager {
  private current: HTMLAudioElement | null = null
  private readonly playedEvents = new Set<string>()

  constructor() {
    window.wird?.audio?.onCommand((command) => this.handle(command))
  }

  play(sound: SpiritualSound, eventId: string): Promise<boolean> {
    return window.wird?.audio?.play(sound, eventId) ?? Promise.resolve(false)
  }

  async stop(): Promise<void> {
    this.stopLocal()
    await window.wird?.audio?.stop()
  }

  private handle(command: SpiritualAudioCommand): void {
    if (command.action === 'stop') {
      this.stopLocal()
      return
    }
    if (this.playedEvents.has(command.eventId)) return
    this.playedEvents.add(command.eventId)
    this.stopLocal()

    const audio = new Audio(new URL(SOUND_PATHS[command.sound], document.baseURI).href)
    audio.preload = 'auto'
    audio.addEventListener('ended', () => {
      if (this.current === audio) this.current = null
    }, { once: true })
    audio.addEventListener('error', () => {
      if (this.current === audio) this.current = null
      console.warn(`تعذر تحميل الصوت المحلي: ${command.sound}`)
    }, { once: true })
    this.current = audio
    void audio.play().catch((error: unknown) => {
      if (this.current === audio) this.current = null
      console.warn(`تعذر تشغيل الصوت المحلي: ${command.sound}`, error)
    })
  }

  private stopLocal(): void {
    if (!this.current) return
    this.current.pause()
    this.current.currentTime = 0
    this.current.src = ''
    this.current = null
  }
}

export const audioManager = new AudioManager()
