import { useState } from 'react'
import { Eye, Info, Moon, Pencil, Settings2, Sun, Trash2, Type } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { OrnamentDivider, toArabicDigits } from '@/components/ornaments'
import { getSurah } from '@/lib/quran-data'
import type { ReadingPlan, WirdSettings } from '@/lib/wird-types'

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
    <div className="flex flex-wrap items-center justify-between gap-4 py-4">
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
  onEditPlan,
  onReset,
}: {
  plan: ReadingPlan
  settings: WirdSettings
  onToggleTheme: () => void
  onUpdateSettings: (change: Partial<WirdSettings>) => void | Promise<void>
  onEditPlan: () => void
  onReset: () => void | Promise<void>
}) {
  const [confirming, setConfirming] = useState(false)
  const startText =
    plan.startType === 'quran'
      ? 'بداية القرآن الكريم'
      : plan.startType === 'page'
        ? `الصفحة ${toArabicDigits(plan.startPage)}`
        : `سورة ${getSurah(plan.startSurah)?.name} — الآية ${toArabicDigits(plan.startAyah)}`

  return (
    <div className="mx-auto max-w-2xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Settings2 className="h-6 w-6" />
        </div>
        <div>
          <h2 className="text-lg font-semibold text-foreground">الإعدادات</h2>
          <p className="text-sm text-muted-foreground">تحكّم في خطة الورد وتجربة القراءة</p>
        </div>
      </div>

      <div className="rounded-2xl border border-gold/30 bg-gold/5 p-6">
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

      <div className="divide-y divide-border rounded-2xl border border-border bg-card px-6">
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
          title="إعادة تعيين بيانات الورد"
          description="حذف الخطة والمواعيد والتقدم والجلسات مع الاحتفاظ بالمظهر"
        >
          {confirming ? (
            <div className="flex gap-2">
              <Button variant="destructive" onClick={() => void onReset()}>
                تأكيد الحذف
              </Button>
              <Button variant="ghost" onClick={() => setConfirming(false)}>
                إلغاء
              </Button>
            </div>
          ) : (
            <Button variant="destructive" onClick={() => setConfirming(true)}>
              <Trash2 className="h-4 w-4" />
              حذف
            </Button>
          )}
        </Row>
      </div>

      <p className="mt-6 text-center text-xs text-muted-foreground">
        نص القرآن الكريم: Tanzil Project — Uthmani 1.1
      </p>
    </div>
  )
}
