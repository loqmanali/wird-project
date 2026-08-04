import { ArrowRight, BookOpenText, Code2, ExternalLink, Heart, Info, LockKeyhole, Volume2 } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function AboutView({ onBack }: { onBack: () => void }) {
  return (
    <div className="about-view page-container max-w-5xl py-7">
      <header className="subpage-header">
        <Button size="icon-sm" variant="ghost" onClick={onBack} aria-label="العودة إلى الإعدادات"><ArrowRight /></Button>
        <span><Info /></span>
        <div><h2>عن وِرد</h2><p>تفاصيل التطبيق ومصادر المحتوى والخصوصية</p></div>
      </header>

      <section className="about-hero">
        <img src="./side-logo-white-gold.svg" alt="وِرد — رفيقك مع القرآن" />
        <div><span>الإصدار 1.0.1</span><h1>رفيق هادئ لبناء ورد قرآني مستمر</h1><p>صُمم وِرد لتنظيم جلسات القراءة، حفظ التقدم، وتقديم تجربة مصحف محلية تحترم تركيزك وخصوصيتك.</p></div>
      </section>

      <section className="about-values-grid">
        <article><LockKeyhole /><h3>خصوصية محلية</h3><p>خطتك وجلساتك وتقدمك محفوظة على جهازك ولا تُرسل إلى أي جهة.</p></article>
        <article><BookOpenText /><h3>يعمل دون إنترنت</h3><p>المصحف والتفاسير الأساسية متاحة محليًا بعد تثبيت التطبيق.</p></article>
        <article><Heart /><h3>الاستمرار قبل الكثرة</h3><p>التجربة مبنية حول جلسات واقعية تساعد على المداومة بهدوء.</p></article>
      </section>

      <section className="about-sources">
        <h2>المصادر والاعتمادات</h2>
        <article><BookOpenText /><div><h3>خط المصحف والتفاسير</h3><p>تُستخدم خطوط QPC V2 لعرض مصحف المدينة، ومصادر التفاسير المحلية من مكتبة QUL المطوّرة من Tarteel.</p><a href="https://qul.tarteel.ai/resources" target="_blank" rel="noreferrer">مكتبة QUL الرسمية <ExternalLink /></a></div></article>
        <article><Volume2 /><div><h3>التلاوات القرآنية</h3><p>التلاوات بصوت الشيخ سعد الغامدي، من مجموعة Ghamadi 40kbps في EveryAyah.</p><a href="https://everyayah.com/recitations_ayat.html" target="_blank" rel="noreferrer">مصدر التلاوات <ExternalLink /></a></div></article>
        <article><Code2 /><div><h3>المشروع</h3><p>كود وِرد مرخّص برخصة MIT، بينما تبقى موارد القرآن والخطوط والتفاسير والتسجيلات خاضعة لحقوق مصادرها.</p><a href="https://github.com/abu-ayesh/wird-project" target="_blank" rel="noreferrer">صفحة المشروع <ExternalLink /></a></div></article>
      </section>

      <p className="about-quran-credit">نص القرآن الكريم: Tanzil Project — Uthmani 1.1</p>
    </div>
  )
}
