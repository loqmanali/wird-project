export function SplashScreen() {
  return (
    <main className="splash-screen" dir="rtl" aria-busy="true" aria-label="جارٍ تشغيل وِرد">
      <div className="splash-ambient splash-ambient-primary" aria-hidden="true" />
      <div className="splash-ambient splash-ambient-gold" aria-hidden="true" />
      <div className="splash-pattern" aria-hidden="true" />
      <div className="splash-frame" aria-hidden="true">
        <i /><i /><i /><i />
      </div>

      <section className="splash-content">
        <div className="splash-brand-panel">
          <span className="splash-kicker"><i /> نظام الورد القرآني <i /></span>
          <div className="splash-brand" aria-label="وِرد">
            <img src="./side-logo-white-gold.svg" alt="وِرد" />
            <p>رفيقك اليومي مع القرآن الكريم</p>
          </div>
          <p className="splash-brand-note">وردٌ يسير، وأثرٌ يبقى</p>
        </div>

        <div className="splash-separator" aria-hidden="true">
          <span />
          <b>✦</b>
          <span />
        </div>

        <div className="splash-message-panel">
          <span className="splash-message-label">سكينة البداية</span>
          <blockquote className="splash-ayah quran-text">
            ﴿ الَّذِينَ آمَنُوا وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ اللَّهِ ۗ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾
          </blockquote>
          <p className="splash-reference">سورة الرعد · الآية ٢٨</p>

          <div className="splash-loading" role="status" aria-live="polite">
            <div className="splash-loading-copy">
              <span>جارٍ تجهيز وِردك</span>
              <small>لحظات ونبدأ معًا</small>
            </div>
            <div className="splash-loading-track"><span /></div>
          </div>
        </div>
      </section>

      <footer className="splash-footer">
        <span />
        <p>ابدأ بالقليل، وداوم عليه</p>
        <span />
      </footer>
    </main>
  )
}
