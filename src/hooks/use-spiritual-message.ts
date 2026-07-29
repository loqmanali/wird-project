import { useEffect, useState } from 'react'
import type { SpiritualMessage, SpiritualOccasion } from '@/lib/wird-types'

export function useSpiritualMessage(occasion: SpiritualOccasion) {
  const [message, setMessage] = useState<SpiritualMessage | null>(null)

  useEffect(() => {
    let cancelled = false
    if (!window.wird?.spiritual) return
    void window.wird.spiritual.get(occasion).then((next) => {
      if (!cancelled) setMessage(next)
    })
    return () => {
      cancelled = true
    }
  }, [occasion])

  return message
}
