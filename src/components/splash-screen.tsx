export function SplashScreen() {
  return (
    <main className="splash-screen" dir="rtl" aria-busy="true" aria-label="جارٍ تشغيل وِرد">
      <div className="splash-glow splash-glow-primary" />
      <div className="splash-glow splash-glow-gold" />
      <div className="splash-pattern" />

      <div className="splash-corner splash-corner-top" aria-hidden="true" />
      <div className="splash-corner splash-corner-bottom" aria-hidden="true" />

      <section className="splash-content">
        <div className="splash-brand" aria-label="وِرد">
          <img src="./side-logo-white-gold.svg" alt="وِرد" />
          <p>رفيقك اليومي مع القرآن الكريم</p>
        </div>

        <div className="splash-divider" aria-hidden="true">
          <span />
          <b>◆</b>
          <span />
        </div>

        <blockquote className="splash-ayah quran-text">
          ﴿ الَّذِينَ آمَنُوا وَتَطْمَئِنُّ قُلُوبُهُم بِذِكْرِ اللَّهِ ۗ أَلَا بِذِكْرِ اللَّهِ تَطْمَئِنُّ الْقُلُوبُ ﴾
        </blockquote>
        <p className="splash-reference">سورة الرعد · الآية ٢٨</p>

        <div className="splash-loading" role="status">
          <div className="splash-loading-track"><span /></div>
          <p>نهيّئ لك لحظة هادئة مع كتاب الله</p>
        </div>
      </section>

      <p className="splash-footer">ابدأ بالقليل، وداوم عليه</p>
    </main>
  )
}
