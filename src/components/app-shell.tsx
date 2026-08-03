import { useEffect, useState } from 'react'
import { BarChart3, BookOpen, Home, Moon, Settings2, Sun } from 'lucide-react'
import { SetupWizard } from '@/components/setup-wizard'
import { ReaderView } from '@/components/reader-view'
import { StatsView } from '@/components/stats-view'
import { SettingsView } from '@/components/settings-view'
import { HomeView } from '@/components/home-view'
import { cn } from '@/lib/utils'
import type { useWird } from '@/hooks/use-wird'

type View = 'home' | 'reader' | 'stats' | 'settings'

const navigation = [
  { id: 'home' as const, label: 'الرئيسية', icon: Home },
  { id: 'reader' as const, label: 'المصحف', icon: BookOpen },
  { id: 'stats' as const, label: 'الإحصائيات', icon: BarChart3 },
  { id: 'settings' as const, label: 'الإعدادات', icon: Settings2 },
]

export function AppShell({ wird }: { wird: ReturnType<typeof useWird> }) {
  const [view, setView] = useState<View>('home')
  const [editing, setEditing] = useState(false)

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
        onCancel={() => setEditing(false)}
        onSave={async (plan) => {
          await wird.createPlan(plan)
          setEditing(false)
          setView('reader')
        }}
      />
    )
  }

  return (
    <div
      className={cn(
        'app-shell min-h-screen bg-background pb-24 md:pb-0',
        wird.activeSession && 'is-focusing',
        !wird.activeSession && wird.requestedSessionId !== null && 'is-pre-session-preview',
      )}
    >
      <aside className="app-side-rail">
        <button className="side-rail-brand" type="button" onClick={() => setView('home')} aria-label="وِرد">
          <img src="./icon-logo-white-gold.svg" alt="" />
          <div>
            <b>وِرد</b>
            <small>رفيقك مع القرآن</small>
          </div>
        </button>

        <nav className="side-rail-nav" aria-label="التنقل الرئيسي">
          {navigation.slice(0, 3).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={cn('side-rail-item', view === item.id && 'is-active')}
                aria-label={item.label}
                aria-current={view === item.id ? 'page' : undefined}
              >
                <Icon />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="side-rail-actions">
          <button className="side-rail-item side-rail-action" type="button" onClick={() => void wird.toggleTheme()} aria-label="تبديل المظهر">
            {wird.settings.theme === 'dark' ? <Sun /> : <Moon />}
            <span>{wird.settings.theme === 'dark' ? 'المظهر النهاري' : 'المظهر الليلي'}</span>
          </button>
          <button
            type="button"
            onClick={() => setView('settings')}
            className={cn('side-rail-item side-rail-action', view === 'settings' && 'is-active')}
            aria-label="الإعدادات"
          >
            <Settings2 />
            <span>الإعدادات</span>
          </button>
        </div>
      </aside>

      {wird.error && (
        <div className="app-error">
          {wird.error}
        </div>
      )}

      <main className="app-content">
        {view === 'home' && (
          <HomeView
            plan={wird.plan}
            sessions={wird.sessions}
            reminderStatus={wird.reminderStatus}
            statistics={wird.statistics}
            onRead={() => setView('reader')}
            onStart={wird.startSession}
            smartSummary={wird.smartSummary}
            smartSuggestion={wird.activeSession ? null : wird.smartSuggestion}
            onApplySuggestion={wird.applySmartSuggestion}
            onSnoozeSuggestion={wird.snoozeSmartSuggestion}
            onDismissSuggestion={wird.dismissSmartSuggestion}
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
            onCreateBackup={wird.createBackup}
            onRestoreBackup={wird.restoreBackup}
            onEditPlan={() => setEditing(true)}
            onReset={wird.resetPlan}
          />
        )}
      </main>

      <nav className="mobile-nav">
        {navigation.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={cn(view === item.id && 'is-active')}
            >
              <Icon />
              {item.label}
            </button>
          )
        })}
      </nav>
    </div>
  )
}
