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
      <Button variant="outline" onClick={onPrevious} disabled={page === 1}>
        <ChevronRight /> <span className="wide-label">الصفحات السابقة</span><span className="single-label">السابقة</span>
      </Button>
      <Button variant="outline" onClick={onNext} disabled={!canGoNext}>
        <span className="wide-label">الصفحات التالية</span><span className="single-label">التالية</span> <ChevronLeft />
      </Button>
    </nav>
  )
}
