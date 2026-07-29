import { useEffect, useState } from 'react'
import { BarChart3, BookOpen, ChevronDown, Home, Moon, Settings2, Sun } from 'lucide-react'
import { SetupWizard } from '@/components/setup-wizard'
import { ReaderView } from '@/components/reader-view'
import { StatsView } from '@/components/stats-view'
import { SettingsView } from '@/components/settings-view'
import { HomeView } from '@/components/home-view'
import { cn } from '@/lib/utils'
import type { useWird } from '@/hooks/use-wird'
import { getSurah } from '@/lib/quran-data'
import { toArabicDigits } from '@/components/ornaments'

type View = 'home' | 'reader' | 'stats' | 'settings'

const navigation = [
  { id: 'home' as const, label: 'الرئيسية', icon: Home },
  { id: 'reader' as const, label: 'القراءة', icon: BookOpen },
  { id: 'stats' as const, label: 'الإحصائيات', icon: BarChart3 },
  { id: 'settings' as const, label: 'الإعدادات', icon: Settings2 },
]

export function AppShell({ wird }: { wird: ReturnType<typeof useWird> }) {
  const [view, setView] = useState<View>('home')
  const [editing, setEditing] = useState(false)
  const [moreOpen, setMoreOpen] = useState(false)

  useEffect(() => {
    if (wird.requestedSessionId !== null) setView('reader')
  }, [wird.requestedSessionId])

  useEffect(() => {
    if (wird.activeSession) setView('reader')
  }, [wird.activeSession])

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
      <header className="app-header">
        <div className="app-header-inner">
          <button className="app-brand" onClick={() => setView('home')}>
            <img src="./icon.webp" alt="" className="h-10 w-10 rounded-xl object-cover" />
            <img src="./logo.webp" alt="وِرد" className="h-9 w-auto max-w-28 object-contain dark:brightness-125" />
          </button>

          <nav className="hidden items-center gap-1 md:flex">
            {navigation.filter((item) => item.id === 'home' || item.id === 'reader').map((item) => {
              const Icon = item.icon
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={cn(
                    'app-nav-item',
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

          <div className="app-reader-context">
            <strong>سورة {getSurah(wird.plan.progress.currentSurah)?.name}</strong>
            <span>الصفحة {toArabicDigits(wird.plan.progress.currentPage)} · الآية {toArabicDigits(wird.plan.progress.currentAyah)}</span>
          </div>

          <div className="app-header-controls">
            <button type="button" onClick={() => void wird.toggleTheme()} aria-label="تبديل المظهر" className="app-header-action">
              {wird.settings.theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <div className="app-more">
              <button className="app-more-trigger" onClick={() => setMoreOpen((open) => !open)}>
                المزيد <ChevronDown />
              </button>
              {moreOpen && (
                <div className="app-more-menu">
                  <button onClick={() => { setView('stats'); setMoreOpen(false) }}><BarChart3 /> الإحصائيات</button>
                  <button onClick={() => { setView('settings'); setMoreOpen(false) }}><Settings2 /> الإعدادات</button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {wird.error && (
        <div className="mx-auto mt-4 max-w-3xl rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {wird.error}
        </div>
      )}

      <main>
        {view === 'home' && (
          <HomeView
            plan={wird.plan}
            sessions={wird.sessions}
            reminderStatus={wird.reminderStatus}
            statistics={wird.statistics}
            onRead={() => setView('reader')}
            onStart={wird.startSession}
          />
        )}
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
                <Icon />
                {item.label}
              </button>
            )
          })}
        </div>
      </nav>
    </div>
  )
}
