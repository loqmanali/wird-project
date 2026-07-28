import { BookOpen } from 'lucide-react'

import { AppShell } from '@/components/app-shell'
import { SetupWizard } from '@/components/setup-wizard'
import { useWird } from '@/hooks/use-wird'

export default function App() {
  const wird = useWird()

  if (!wird.ready) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-background">
        <div className="flex h-14 w-14 animate-pulse items-center justify-center rounded-2xl bg-primary text-primary-foreground">
          <BookOpen className="h-7 w-7" />
        </div>
      </main>
    )
  }

  if (!wird.plan) {
    return <SetupWizard onSave={wird.createPlan} />
  }

  return <AppShell wird={wird} />
}
