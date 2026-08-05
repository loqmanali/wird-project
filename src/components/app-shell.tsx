import { useEffect, useState } from 'react'
import { BarChart3, BookOpen, CalendarDays, DatabaseBackup, Home, Info, Menu, Moon, PanelRightClose, PanelRightOpen, Settings2, Sun, X } from 'lucide-react'
import { SetupWizard } from '@/components/setup-wizard'
import { ReaderView } from '@/components/reader-view'
import { StatsView } from '@/components/stats-view'
import { SettingsView } from '@/components/settings-view'
import { HomeView } from '@/components/home-view'
import { SessionsView } from '@/components/sessions-view'
import { DataBackupView } from '@/components/data-backup-view'
import { AboutView } from '@/components/about-view'
import { PlanManagementView } from '@/components/plan-management-view'
import { cn } from '@/lib/utils'
import type { useWird } from '@/hooks/use-wird'

type View = 'home' | 'reader' | 'sessions' | 'plan-management' | 'stats' | 'settings' | 'backup' | 'about'

const navigation = [
  { id: 'home' as const, label: 'الرئيسية', icon: Home },
  { id: 'reader' as const, label: 'المصحف', icon: BookOpen },
  { id: 'sessions' as const, label: 'الجلسات', icon: CalendarDays },
  { id: 'stats' as const, label: 'الإحصائيات', icon: BarChart3 },
  { id: 'backup' as const, label: 'النسخ الاحتياطي', icon: DatabaseBackup },
  { id: 'about' as const, label: 'عن وِرد', icon: Info },
  { id: 'settings' as const, label: 'الإعدادات', icon: Settings2 },
]

export function AppShell({ wird }: { wird: ReturnType<typeof useWird> }) {
  const [view, setView] = useState<View>('home')
  const [editing, setEditing] = useState(false)
  const [readerNavOpen, setReaderNavOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => localStorage.getItem('wird:sidebar-collapsed') === 'true',
  )

  const changeView = (next: View) => {
    setView(next)
    setReaderNavOpen(false)
  }

  useEffect(() => {
    if (wird.requestedSessionId !== null) setView('reader')
  }, [wird.requestedSessionId])

  useEffect(() => {
    if (wird.activeSession) setView('reader')
  }, [wird.activeSession])

  useEffect(() => {
    if (!readerNavOpen) return
    const close = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setReaderNavOpen(false)
    }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [readerNavOpen])

  useEffect(() => {
    localStorage.setItem('wird:sidebar-collapsed', String(sidebarCollapsed))
  }, [sidebarCollapsed])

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
        view === 'reader' && 'is-reader-view',
        readerNavOpen && 'is-reader-nav-open',
        sidebarCollapsed && 'is-sidebar-collapsed',
        wird.activeSession && 'is-focusing',
        !wird.activeSession && wird.requestedSessionId !== null && 'is-pre-session-preview',
      )}
    >
      <aside className="app-side-rail">
        <button
          className="side-rail-collapse"
          type="button"
          onClick={() => setSidebarCollapsed((collapsed) => !collapsed)}
          aria-label={sidebarCollapsed ? 'توسيع القائمة الجانبية' : 'تصغير القائمة الجانبية'}
          title={sidebarCollapsed ? 'توسيع القائمة' : 'تصغير القائمة'}
        >
          {sidebarCollapsed ? <PanelRightOpen /> : <PanelRightClose />}
        </button>
        <button className="side-rail-brand" type="button" onClick={() => changeView('home')} aria-label="وِرد">
          <img className="side-rail-full-logo" src="./side-logo-white-gold.svg" alt="وِرد — رفيقك مع القرآن" />
          <img className="side-rail-compact-logo" src="./icon-logo-white-gold.svg" alt="" />
        </button>

        <nav className="side-rail-nav" aria-label="التنقل الرئيسي">
          {navigation.slice(0, 6).map((item) => {
            const Icon = item.icon
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => changeView(item.id)}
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
            onClick={() => changeView('settings')}
            className={cn('side-rail-item side-rail-action', view === 'settings' && 'is-active')}
            aria-label="الإعدادات"
          >
            <Settings2 />
            <span>الإعدادات</span>
          </button>
        </div>
      </aside>

      {view === 'reader' && (
        <>
          <button
            className="reader-nav-trigger"
            type="button"
            onClick={() => setReaderNavOpen((open) => !open)}
            aria-label={readerNavOpen ? 'إغلاق قائمة التنقل' : 'فتح قائمة التنقل'}
            aria-expanded={readerNavOpen}
          >
            {readerNavOpen ? <X /> : <Menu />}
          </button>
          <button
            className="reader-nav-backdrop"
            type="button"
            aria-label="إغلاق قائمة التنقل"
            onClick={() => setReaderNavOpen(false)}
          />
        </>
      )}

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
            onRead={() => changeView('reader')}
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
        {view === 'sessions' && (
          <SessionsView
            sessions={wird.sessions}
            history={wird.sessionHistory}
            activeSession={wird.activeSession}
            reminderStatus={wird.reminderStatus}
            onStart={wird.startSession}
            onPostpone={wird.postponeSession}
            onOpenReader={() => changeView('reader')}
            onManagePlan={() => changeView('plan-management')}
          />
        )}
        {view === 'plan-management' && wird.sessionPlan && (
          <PlanManagementView
            snapshot={wird.sessionPlan}
            onBack={() => changeView('sessions')}
            onSave={wird.applySessionPlan}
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
        {view === 'backup' && (
          <DataBackupView
            onBack={() => changeView('settings')}
            onCreateBackup={wird.createBackup}
            onRestoreBackup={wird.restoreBackup}
          />
        )}
        {view === 'about' && <AboutView onBack={() => changeView('settings')} />}
      </main>

      <nav className="mobile-nav">
        {navigation.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => changeView(item.id)}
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
