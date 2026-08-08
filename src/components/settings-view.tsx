import { useState } from 'react'
import {
  Bell,
  BookOpenText,
  DatabaseBackup,
  Download,
  Eye,
  Info,
  Loader2,
  Minus,
  Moon,
  Pencil,
  Plus,
  Power,
  Settings2,
  Sparkles,
  Sun,
  Trash2,
  Type,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { OrnamentDivider, toArabicDigits } from '@/components/ornaments'
import { getSurah } from '@/lib/quran-data'
import type { BackupActionResult, ReadingPlan, WirdSettings } from '@/lib/wird-types'
import { audioManager } from '@/lib/audio-manager'

const isMac = typeof window !== 'undefined' && window.wirdDesktop?.platform === 'darwin'

// The fallback branch is the existing Windows copy verbatim, so nothing changes on
// Windows or in a plain browser where wirdDesktop is absent.
const platformCopy = isMac
  ? {
      startupTitle: 'تشغيل وِرد مع macOS',
      notificationsDescription: 'عرض تذكير macOS عند حلول موعد الجلسة',
      trayTitle: 'فتح وِرد من شريط القوائم',
      trayDescription: 'أيقونة وِرد في شريط القوائم أعلى الشاشة',
    }
  : {
      startupTitle: 'تشغيل وِرد مع Windows',
      notificationsDescription: 'عرض تذكير Windows عند حلول موعد الجلسة',
      trayTitle: 'فتح وِرد من Tray',
      trayDescription: 'انقر مرتين على أيقونة وِرد بجانب ساعة Windows',
    }

function Row({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <div className="settings-row flex flex-wrap items-center justify-between gap-4 py-4">
      <div>
        <div className="font-medium text-foreground">{title}</div>
        <div className="mt-0.5 text-sm text-muted-foreground">{description}</div>
      </div>
      {children}
    </div>
  )
}

export function SettingsView({
  plan,
  settings,
  onToggleTheme,
  onUpdateSettings,
  onSetStartupEnabled,
  onSetCloseBehavior,
  onTestNotification,
  onCreateBackup,
  onRestoreBackup,
  onEditPlan,
  onReset,
}: {
  plan: ReadingPlan
  settings: WirdSettings
  onToggleTheme: () => void
  onUpdateSettings: (change: Partial<WirdSettings>) => void | Promise<void>
  onSetStartupEnabled: (enabled: boolean) => void | Promise<void>
  onSetCloseBehavior: (behavior: 'tray' | 'quit') => void | Promise<void>
  onTestNotification: () => void | Promise<void>
  onCreateBackup: () => Promise<BackupActionResult | undefined>
  onRestoreBackup: () => Promise<BackupActionResult | undefined>
  onEditPlan: () => void
  onReset: () => void | Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const [backupAction, setBackupAction] = useState<'create' | 'restore' | null>(null)
  const startText =
    plan.startType === 'quran'
      ? 'بداية القرآن الكريم'
      : plan.startType === 'page'
        ? `الصفحة ${toArabicDigits(plan.startPage)}`
        : `سورة ${getSurah(plan.startSurah)?.name} — الآية ${toArabicDigits(plan.startAyah)}`

  async function runBackupAction(action: 'create' | 'restore') {
    if (backupAction) return
    setBackupAction(action)
    try {
      const result = await (action === 'create' ? onCreateBackup() : onRestoreBackup())
      if (!result || result.status === 'cancelled') return
      if (result.status === 'success') toast.success(result.title, { description: result.message })
      else toast.error(result.title, { description: result.message })
    } catch {
      toast.error('تعذر تنفيذ العملية', {
        description: 'حدث خطأ غير متوقع، ولم يتم إجراء أي تغيير على بياناتك.',
      })
    } finally {
      setBackupAction(null)
    }
  }

  return (
    <div className="settings-view page-container max-w-3xl py-7">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Settings2 className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">الإعدادات</h2>
          <p className="text-sm text-muted-foreground">تحكّم في خطة الورد وتجربة القراءة</p>
        </div>
      </div>

      <div className="elevated-panel rounded-2xl border border-gold/30 bg-gold/5 p-6">
        <div className="mb-3 flex items-center gap-2 font-semibold text-foreground">
          <Info className="h-4 w-4 text-gold" />
          خطة الورد الحالية
        </div>
        <p className="text-foreground">نقطة البداية: {startText}</p>
        <p className="mt-1 text-sm text-muted-foreground">
          {toArabicDigits(plan.sessionsPerDay)} جلسات يوميًا
        </p>
        <Button variant="outline" onClick={onEditPlan} className="mt-4">
          <Pencil className="h-4 w-4" />
          تعديل الخطة
        </Button>
      </div>

      <OrnamentDivider className="my-6" />

      <h3 className="mb-3 font-semibold text-foreground">المظهر والقراءة</h3>
      <div className="elevated-panel divide-y divide-border rounded-2xl border border-border bg-card px-4 sm:px-6">
        <Row
          title="المظهر"
          description={settings.theme === 'dark' ? 'الوضع الليلي مفعّل' : 'الوضع الفاتح مفعّل'}
        >
          <Button variant="secondary" onClick={onToggleTheme}>
            {settings.theme === 'dark' ? <Sun /> : <Moon />}
            {settings.theme === 'dark' ? 'فاتح' : 'ليلي'}
          </Button>
        </Row>

        <Row title="حجم خط القرآن" description={`${toArabicDigits(settings.quranFontSize)} بكسل`}>
          <div className="flex items-center gap-2">
            <Type className="h-4 w-4 text-muted-foreground" />
            <input
              type="range"
              min={18}
              max={64}
              value={settings.quranFontSize}
              onChange={(event) =>
                void onUpdateSettings({ quranFontSize: Number(event.target.value) })
              }
            />
          </div>
        </Row>

        <Row title="تكبير صفحة المصحف" description={`${toArabicDigits(settings.mushafZoom)}%`}>
          <div className="flex items-center gap-2">
            <Minus className="h-4 w-4 text-muted-foreground" />
            <input
              type="range"
              min={80}
              max={160}
              step={10}
              value={settings.mushafZoom}
              onChange={(event) =>
                void onUpdateSettings({ mushafZoom: Number(event.target.value) })
              }
              aria-label="تكبير صفحة المصحف"
            />
            <Plus className="h-4 w-4 text-muted-foreground" />
          </div>
        </Row>

        <Row title="عرض صفحات المصحف" description="يتكيّف تلقائيًا مع المساحة المتاحة">
          <select
            className="reader-setting-select"
            value={settings.readerPageMode}
            onChange={(event) => void onUpdateSettings({ readerPageMode: event.target.value as WirdSettings['readerPageMode'] })}
            aria-label="وضع عرض صفحات المصحف"
          >
            <option value="auto">تلقائي</option>
            <option value="single">صفحة واحدة</option>
            <option value="spread">صفحتان</option>
          </select>
        </Row>

        <Row title="ملاءمة المصحف" description="الحجم يتبع مساحة القراءة دون تغيير الأسطر">
          <select
            className="reader-setting-select"
            value={settings.readerFitMode}
            onChange={(event) => void onUpdateSettings({ readerFitMode: event.target.value as WirdSettings['readerFitMode'] })}
            aria-label="طريقة ملاءمة المصحف"
          >
            <option value="height">ملاءمة الارتفاع</option>
            <option value="width">ملاءمة العرض</option>
            <option value="custom">حجم مخصص</option>
          </select>
        </Row>

        <Row
          title="أرقام الآيات"
          description={settings.showAyahNumbers ? 'تظهر بجوار الآيات' : 'مخفية'}
        >
          <Button
            variant="secondary"
            onClick={() =>
              void onUpdateSettings({ showAyahNumbers: !settings.showAyahNumbers })
            }
          >
            <Eye className="h-4 w-4" />
            {settings.showAyahNumbers ? 'إخفاء' : 'إظهار'}
          </Button>
        </Row>

        <Row
          title="البطاقات الإيمانية"
          description="بطاقة هادئة ومناسبة تظهر في محطات محددة فقط"
        >
          <Button
            variant={settings.spiritualMessagesEnabled ? 'default' : 'secondary'}
            onClick={() =>
              void onUpdateSettings({
                spiritualMessagesEnabled: !settings.spiritualMessagesEnabled,
              })
            }
          >
            <Sparkles className="h-4 w-4" />
            {settings.spiritualMessagesEnabled ? 'مفعّلة' : 'متوقفة'}
          </Button>
        </Row>

        <Row
          title="المحتوى المعروض"
          description="اختر نوع البطاقات التي تناسبك"
        >
          <select
            value={settings.spiritualContentMode}
            disabled={!settings.spiritualMessagesEnabled}
            onChange={(event) =>
              void onUpdateSettings({
                spiritualContentMode: event.target.value as WirdSettings['spiritualContentMode'],
              })
            }
            className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
          >
            <option value="all">الكل</option>
            <option value="verse_dua">آيات وأدعية</option>
            <option value="hadith">أحاديث</option>
            <option value="encouragement">رسائل تشجيعية</option>
          </select>
        </Row>

      </div>

      <OrnamentDivider className="my-6" />

      <div className="mb-3 flex items-center gap-2 font-semibold text-foreground">
        <Sparkles className="h-5 w-5 text-primary" />
        الملخص والاقتراحات الذكية
      </div>
      <div className="elevated-panel rounded-2xl border border-border bg-card px-6">
        <Row
          title="اقتراح تحسينات على خطة الورد بناءً على جلساتي"
          description="يتم التحليل محليًا على جهازك، ولا تُرسل بيانات قراءتك إلى أي جهة."
        >
          <Button
            variant={settings.smartSuggestionsEnabled ? 'default' : 'secondary'}
            onClick={() => {
              const enabled = !settings.smartSuggestionsEnabled
              void Promise.resolve(onUpdateSettings({ smartSuggestionsEnabled: enabled })).then(() => {
                if (!enabled) toast.success('تم إيقاف اقتراحات تعديل الخطة. سيبقى ملخص قراءتك متاحًا.')
              })
            }}
          >
            {settings.smartSuggestionsEnabled ? 'مفعّلة' : 'متوقفة'}
          </Button>
        </Row>
      </div>

      <OrnamentDivider className="my-6" />

      <div className="mb-3 flex items-center gap-2 font-semibold text-foreground">
        <Bell className="h-5 w-5 text-primary" />
        التشغيل والتذكيرات
      </div>

      <div className="mt-7 rounded-2xl border border-destructive/35 bg-destructive/5 p-5">
        <h3 className="font-semibold text-destructive">منطقة الخطر</h3>
        <p className="mt-1 text-sm text-muted-foreground">حذف الخطة والمواعيد والتقدم والجلسات مع الاحتفاظ بالمظهر.</p>
        <div className="mt-4">
          {confirming ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="destructive" onClick={() => void onReset()}>تأكيد الحذف</Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>إلغاء</Button>
            </div>
          ) : (
            <Button variant="destructive" onClick={() => setConfirming(true)}>
              <Trash2 className="h-4 w-4" />إعادة تعيين بيانات الورد
            </Button>
          )}
        </div>
      </div>
      <div className="elevated-panel divide-y divide-border rounded-2xl border border-border bg-card px-6">
        <Row
          title={platformCopy.startupTitle}
          description="تشغيل التطبيق عند تسجيل الدخول"
        >
          <Button
            variant={settings.startupEnabled ? 'default' : 'secondary'}
            onClick={() => void onSetStartupEnabled(!settings.startupEnabled)}
          >
            <Power className="h-4 w-4" />
            {settings.startupEnabled ? 'مفعّل' : 'معطّل'}
          </Button>
        </Row>

        <Row
          title="إشعارات الجلسات"
          description={platformCopy.notificationsDescription}
        >
          <Button
            variant={settings.notificationsEnabled ? 'default' : 'secondary'}
            onClick={() =>
              void onUpdateSettings({
                notificationsEnabled: !settings.notificationsEnabled,
              })
            }
          >
            {settings.notificationsEnabled ? 'مفعّلة' : 'معطّلة'}
          </Button>
        </Row>

        <Row
          title="تشغيل الأصوات القرآنية والإيمانية"
          description="تشغيل الآيات والتذكيرات الصوتية عند فتح وِرد ومواعيد الجلسات وإكمالها."
        >
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant={settings.spiritualAudioEnabled ? 'default' : 'secondary'}
              aria-pressed={settings.spiritualAudioEnabled}
              onClick={() =>
                void onUpdateSettings({
                  spiritualAudioEnabled: !settings.spiritualAudioEnabled,
                })
              }
            >
              {settings.spiritualAudioEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              {settings.spiritualAudioEnabled ? 'مفعّلة' : 'معطّلة'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={!settings.spiritualAudioEnabled}
              onClick={() => void audioManager.play('app-open', `audio-test:${Date.now()}`)}
            >
              تجربة الصوت
            </Button>
            <Button size="sm" variant="ghost" onClick={() => void audioManager.stop()}>
              إيقاف الصوت
            </Button>
          </div>
        </Row>

        <Row
          title="ودجة ما قبل الجلسة"
          description="إظهار تذكير هادئ قبل موعد الجلسة بدقيقة"
        >
          <Button
            variant={settings.preSessionWidgetEnabled ? 'default' : 'secondary'}
            onClick={() =>
              void onUpdateSettings({
                preSessionWidgetEnabled: !settings.preSessionWidgetEnabled,
              })
            }
          >
            {settings.preSessionWidgetEnabled ? 'مفعّلة' : 'معطّلة'}
          </Button>
        </Row>

        <Row title="عند إغلاق النافذة" description="حدد سلوك زر الإغلاق X">
          <div className="flex flex-col gap-2 text-sm text-foreground">
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={settings.closeBehavior === 'tray'}
                onChange={() => void onSetCloseBehavior('tray')}
              />
              تصغير إلى شريط النظام
            </label>
            <label className="flex items-center gap-2">
              <input
                type="radio"
                checked={settings.closeBehavior === 'quit'}
                onChange={() => void onSetCloseBehavior('quit')}
              />
              إغلاق البرنامج بالكامل
            </label>
          </div>
        </Row>

        <Row
          title="اختبار الإشعار"
          description="يرسل إشعارًا تجريبيًا دون إنشاء جلسة"
        >
          <Button variant="outline" onClick={() => void onTestNotification()}>
            <Bell className="h-4 w-4" />
            إرسال إشعار تجريبي
          </Button>
        </Row>

        <Row
          title={platformCopy.trayTitle}
          description={platformCopy.trayDescription}
        >
          <span className="text-xs text-muted-foreground">الأيقونة تعمل في الخلفية</span>
        </Row>
      </div>

      {false && (
      <>
      <OrnamentDivider className="my-6" />

      <div className="mb-3 flex items-center gap-2 font-semibold text-foreground">
        <DatabaseBackup className="h-5 w-5 text-primary" />
        البيانات والنسخ الاحتياطي
      </div>
      <div className="elevated-panel divide-y divide-border rounded-2xl border border-border bg-card px-6">
        <Row
          title="إنشاء نسخة احتياطية"
          description="حفظ الخطة والجلسات والتقدم والإحصائيات والإعدادات في ملف آمن"
        >
          <Button
            variant="outline"
            disabled={backupAction !== null}
            onClick={() => void runBackupAction('create')}
          >
            {backupAction === 'create' ? <Loader2 className="animate-spin" /> : <Download />}
            {backupAction === 'create' ? 'جارٍ إنشاء النسخة…' : 'إنشاء نسخة احتياطية'}
          </Button>
        </Row>
        <Row
          title="استعادة نسخة احتياطية"
          description="فحص النسخة واستعادة بيانات وِرد، ثم إعادة تشغيل التطبيق"
        >
          <Button
            variant="secondary"
            disabled={backupAction !== null}
            onClick={() => void runBackupAction('restore')}
          >
            {backupAction === 'restore' ? <Loader2 className="animate-spin" /> : <Upload />}
            {backupAction === 'restore' ? 'جارٍ فحص النسخة…' : 'استعادة نسخة احتياطية'}
          </Button>
        </Row>
      </div>

      <div className="mt-6 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Info className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-semibold text-foreground">حول البرنامج — خط المصحف</h3>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">
              يستخدم وِرد خطوط QPC V2 لعرض صفحات مصحف المدينة. طوّر الخط مجمع الملك فهد لطباعة المصحف الشريف اعتمادًا على خط عثمان طه، وتم الحصول عليه من مكتبة QUL المطوّرة من Tarteel.
            </p>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              ملفات الخط موارد تابعة لطرف ثالث، ولا يشملها ترخيص كود وِرد.
            </p>
            <a
              href="https://qul.tarteel.ai/resources/font/249"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              فتح صفحة المورد الرسمية
            </a>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <BookOpenText className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-semibold text-foreground">حول البرنامج — مصادر التفاسير</h3>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">
              قواعد التفاسير المحلية مأخوذة من مكتبة QUL المطوّرة من Tarteel، وتشمل: تفسير السعدي، والتفسير الميسر، وتفسير ابن كثير، وتفسير الطبري، وتفسير القرطبي.
            </p>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              تُعرض النصوص من ملفات المصدر المحلية دون تعديل محتواها، ولا يشملها ترخيص كود وِرد.
            </p>
            <a
              href="https://qul.tarteel.ai/resources"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              فتح مكتبة QUL الرسمية
            </a>
          </div>
        </div>
      </div>

      <div className="mt-4 rounded-2xl border border-border bg-card p-5">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Volume2 className="h-5 w-5" />
          </span>
          <div>
            <h3 className="font-semibold text-foreground">حول البرنامج — التلاوات القرآنية</h3>
            <p className="mt-1 text-sm leading-7 text-muted-foreground">
              التلاوات القرآنية بصوت الشيخ سعد الغامدي، والمصدر EveryAyah — مجموعة Ghamadi 40kbps.
            </p>
            <p className="mt-2 text-xs leading-6 text-muted-foreground">
              جميع حقوق التسجيلات تعود إلى القارئ وأصحاب الحقوق، ولا يشملها ترخيص كود وِرد، ولا يدّعي المشروع ملكيتها. تُستخدم المقاطع كتذكيرات قرآنية مجانية داخل التطبيق فقط.
            </p>
            <a
              href="https://everyayah.com/recitations_ayat.html"
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              فتح صفحة مصدر التلاوات
            </a>
          </div>
        </div>
      </div>

      <p className="mt-4 text-center text-xs text-muted-foreground">
        نص القرآن الكريم: Tanzil Project — Uthmani 1.1
      </p>
      </>
      )}
    </div>
  )
}
