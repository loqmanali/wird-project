import { ipcMain } from 'electron'
import type { SpiritualAudioService } from '../services/spiritual-audio-service'

export function registerSpiritualAudioIpc(audio: SpiritualAudioService): void {
  ipcMain.handle('wird:audio:play', (event, sound: unknown, eventId: unknown) =>
    audio.play(sound, eventId, event.sender),
  )
  ipcMain.handle('wird:audio:stop', () => audio.stop())
}
