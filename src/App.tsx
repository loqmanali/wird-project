import { useEffect, useState } from 'react'

import { AppShell } from '@/components/app-shell'
import { SetupWizard } from '@/components/setup-wizard'
import { SplashScreen } from '@/components/splash-screen'
import { useWird } from '@/hooks/use-wird'

export default function App() {
  const wird = useWird()
  const [minimumSplashElapsed, setMinimumSplashElapsed] = useState(false)

  useEffect(() => {
    const timer = window.setTimeout(() => setMinimumSplashElapsed(true), 4_500)
    return () => window.clearTimeout(timer)
  }, [])

  if (!wird.ready || !minimumSplashElapsed) return <SplashScreen />

  if (!wird.plan) {
    return <SetupWizard onSave={wird.createPlan} onCancel={() => window.close()} />
  }

  return <AppShell wird={wird} />
}
