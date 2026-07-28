export {}

import type { WirdApi } from '@/lib/wird-types'

declare global {
  interface Window {
    wirdDesktop?: {
      isElectron: true
      getVersion: () => Promise<string>
    }
    wird?: WirdApi
  }
}
