import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function ReadingNavigation({ page, canGoNext = page < 604, onPrevious, onNext }: {
  page: number
  canGoNext?: boolean
  onPrevious: () => void
  onNext: () => void
}) {
  return (
    <nav className="reading-navigation" aria-label="التنقل بين صفحات المصحف">
      <Button
        variant="outline"
        className="mushaf-nav-button"
        onClick={onPrevious}
        disabled={page === 1}
        aria-keyshortcuts="ArrowRight"
        title="الصفحات السابقة — سهم اليمين"
      >
        <span className="mushaf-nav-icon" aria-hidden="true"><ChevronRight /></span>
        <span className="mushaf-nav-copy">
          <strong><span className="wide-label">الصفحات السابقة</span><span className="single-label">السابقة</span></strong>
          <small>سهم اليمين</small>
        </span>
      </Button>
      <Button
        variant="outline"
        className="mushaf-nav-button"
        onClick={onNext}
        disabled={!canGoNext}
        aria-keyshortcuts="ArrowLeft"
        title="الصفحات التالية — سهم اليسار"
      >
        <span className="mushaf-nav-copy">
          <strong><span className="wide-label">الصفحات التالية</span><span className="single-label">التالية</span></strong>
          <small>سهم اليسار</small>
        </span>
        <span className="mushaf-nav-icon" aria-hidden="true"><ChevronLeft /></span>
      </Button>
    </nav>
  )
}
