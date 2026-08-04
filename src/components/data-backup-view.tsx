import { useState } from 'react'
import { ArrowRight, CheckCircle2, DatabaseBackup, Download, HardDrive, Loader2, RotateCcw, ShieldCheck, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import type { BackupActionResult } from '@/lib/wird-types'

export function DataBackupView({ onBack, onCreateBackup, onRestoreBackup }: {
  onBack: () => void
  onCreateBackup: () => Promise<BackupActionResult | undefined>
  onRestoreBackup: () => Promise<BackupActionResult | undefined>
}) {
  const [action, setAction] = useState<'create' | 'restore' | null>(null)

  async function run(nextAction: 'create' | 'restore') {
    if (action) return
    setAction(nextAction)
    try {
      const result = await (nextAction === 'create' ? onCreateBackup() : onRestoreBackup())
      if (!result || result.status === 'cancelled') return
      if (result.status === 'success') toast.success(result.title, { description: result.message })
      else toast.error(result.title, { description: result.message })
    } catch {
      toast.error('تعذر تنفيذ العملية', { description: 'لم يتم إجراء أي تغيير على بياناتك.' })
    } finally {
      setAction(null)
    }
  }

  return (
    <div className="data-backup-view page-container max-w-5xl py-7">
      <header className="subpage-header">
        <Button size="icon-sm" variant="ghost" onClick={onBack} aria-label="العودة إلى الإعدادات"><ArrowRight /></Button>
        <span><DatabaseBackup /></span>
        <div><h2>البيانات والنسخ الاحتياطي</h2><p>احتفظ بنسخة آمنة من بيانات وِرد أو استعدها عند الحاجة</p></div>
      </header>

      <section className="backup-privacy-banner">
        <ShieldCheck />
        <div><h3>بياناتك تبقى على جهازك</h3><p>تُنشأ النسخة محليًا ولا تُرفع إلى أي خادم. أنت تختار مكان حفظ الملف.</p></div>
      </section>

      <div className="backup-actions-grid">
        <article className="backup-action-card is-create">
          <span className="backup-action-icon"><Download /></span>
          <div><small>حفظ بياناتك</small><h3>إنشاء نسخة احتياطية</h3><p>تشمل الخطة والجلسات والتقدم والإحصائيات والإعدادات والعلامات المحفوظة.</p></div>
          <Button size="lg" disabled={action !== null} onClick={() => void run('create')}>{action === 'create' ? <Loader2 className="animate-spin" /> : <Download />}{action === 'create' ? 'جارٍ إنشاء النسخة…' : 'اختيار مكان الحفظ'}</Button>
        </article>
        <article className="backup-action-card is-restore">
          <span className="backup-action-icon"><Upload /></span>
          <div><small>استرجاع بياناتك</small><h3>استعادة نسخة احتياطية</h3><p>يتم فحص الملف أولًا، وإنشاء نقطة رجوع آمنة قبل استبدال البيانات الحالية.</p></div>
          <Button size="lg" variant="secondary" disabled={action !== null} onClick={() => void run('restore')}>{action === 'restore' ? <Loader2 className="animate-spin" /> : <RotateCcw />}{action === 'restore' ? 'جارٍ فحص النسخة…' : 'اختيار ملف الاستعادة'}</Button>
        </article>
      </div>

      <section className="backup-details-card">
        <header><HardDrive /><div><h3>ماذا تتضمن النسخة؟</h3><p>ملف واحد قابل للنقل والحفظ على قرص خارجي.</p></div></header>
        <div className="backup-inclusions">
          {['خطة الورد ومواعيد الجلسات', 'موضع القراءة والتقدم', 'سجل الجلسات والإحصائيات', 'إعدادات القراءة والتفسير'].map((item) => <span key={item}><CheckCircle2 />{item}</span>)}
        </div>
        <p className="backup-note">نص القرآن وملفات المصحف والتفاسير ليست ضمن النسخة؛ لأنها موارد ثابتة موجودة أصلًا داخل التطبيق.</p>
      </section>
    </div>
  )
}
