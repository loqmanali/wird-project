import { useEffect, useState } from 'react'
import { BarChart3, BookOpen, Moon, Settings2, Sun } from 'lucide-react'
import { SetupWizard } from '@/components/setup-wizard'
import { ReaderView } from '@/components/reader-view'
import { StatsView } from '@/components/stats-view'
import { SettingsView } from '@/components/settings-view'
import { StarMark } from '@/components/ornaments'
import { cn } from '@/lib/utils'
import type { useWird } from '@/hooks/use-wird'

type View = 'reader' | 'stats' | 'settings'

const navigation = [
  { id: 'reader' as const, label: 'القراءة', icon: BookOpen },
  { id: 'stats' as const, label: 'الإحصائيات', icon: BarChart3 },
  { id: 'settings' as const, label: 'الإعدادات', icon: Settings2 },
]

export function AppShell({ wird }: { wird: ReturnType<typeof useWird> }) {
  const [view, setView] = useState<View>('reader')
  const [editing, setEditing] = useState(false)

  useEffect(() => {
    if (wird.requestedSessionId !== null) setView('reader')
  }, [wird.requestedSessionId])

  if (!wird.plan) return null

  if (editing) {
    return (
      <SetupWizard
        initial={wird.plan}
        onSave={async (plan) => {
          await wird.createPlan(plan)
          setEditing(false)
          setView('reader')
        }}
      />
    )
  }

  return (
    <div className={cn(
      'app-shell min-h-screen bg-background pb-24 md:pb-0',
      wird.activeSession && 'is-focusing',
      !wird.activeSession && wird.requestedSessionId !== null && 'is-pre-session-preview',
    )}>
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xl font-bold text-foreground">وِرد</span>
              <StarMark className="h-4 w-4 text-gold" />
            </div>
          </div>

          <nav className="hidden items-center gap-1 md:flex">
            {navigation.map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={cn(
                    'flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium transition',
                    view === item.id
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                  )}
                >
                  <Icon className="h-5 w-5" />
                  {item.label}
                </button>
              )
            })}
          </nav>

          <button
            type="button"
            onClick={() => void wird.toggleTheme()}
            aria-label="تبديل المظهر"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground"
          >
            {wird.settings.theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {wird.error && (
        <div className="mx-auto mt-4 max-w-3xl rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {wird.error}
        </div>
      )}

      <main>
        {view === 'reader' && (
          <ReaderView
            plan={wird.plan}
            sessions={wird.sessions}
            activeSession={wird.activeSession}
            settings={wird.settings}
            reminderStatus={wird.reminderStatus}
            requestedSessionId={wird.requestedSessionId}
            onStart={wird.startSession}
            onPostpone={wird.postponeSession}
            onSaveProgress={wird.saveSessionProgress}
            onComplete={wird.completeSession}
            onToggleTheme={wird.toggleTheme}
            onUpdateSettings={wird.updateSettings}
          />
        )}
        {view === 'stats' && <StatsView statistics={wird.statistics} />}
        {view === 'settings' && (
          <SettingsView
            plan={wird.plan}
            settings={wird.settings}
            onToggleTheme={() => void wird.toggleTheme()}
            onUpdateSettings={wird.updateSettings}
            onSetStartupEnabled={wird.setStartupEnabled}
            onSetCloseBehavior={wird.setCloseBehavior}
            onTestNotification={wird.testNotification}
            onEditPlan={() => setEditing(true)}
            onReset={wird.resetPlan}
          />
        )}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/90 backdrop-blur-md md:hidden">
        <div className="mx-auto flex max-w-md items-center justify-around px-2 py-2">
          {navigation.map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={cn(
                  'flex flex-1 flex-col items-center gap-1 rounded-lg py-2 text-xs font-medium',
                  view === item.id ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
