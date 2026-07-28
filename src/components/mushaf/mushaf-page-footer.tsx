import { toArabicDigits } from '@/components/ornaments'

export function MushafPageFooter({ page }: { page: number }) {
  return <footer className="mushaf-page-footer">{toArabicDigits(page)}</footer>
}
