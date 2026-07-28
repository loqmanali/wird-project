import { BookOpenCheck, Eye, EyeOff, Minus, Moon, Plus, RotateCcw, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function ReadingToolbar({ page, theme, showNumbers, onFontChange, onToggleTheme, onToggleNumbers, onGoToPage, onReturnToStart }: {
  page: number
  theme: 'light' | 'dark'
  showNumbers: boolean
  onFontChange: (change: number) => void
  onToggleTheme: () => void
  onToggleNumbers: () => void
  onGoToPage: (page: number) => void
  onReturnToStart: () => void
}) {
  return (
    <div className="reading-toolbar" aria-label="أدوات القراءة">
      <div className="toolbar-group">
        <Button size="icon-sm" variant="ghost" aria-label="تكبير الخط" onClick={() => onFontChange(2)}><Plus /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="تصغير الخط" onClick={() => onFontChange(-2)}><Minus /></Button>
        <Button size="icon-sm" variant="ghost" aria-label="تبديل المظهر" onClick={onToggleTheme}>{theme === 'dark' ? <Sun /> : <Moon />}</Button>
        <Button size="icon-sm" variant="ghost" aria-label="إظهار أو إخفاء أرقام الآيات" onClick={onToggleNumbers}>{showNumbers ? <Eye /> : <EyeOff />}</Button>
      </div>
      <label className="page-jump">
        <BookOpenCheck />
        <span>صفحة</span>
        <input type="number" min={1} max={604} value={page} onChange={(event) => onGoToPage(Number(event.target.value))} />
      </label>
      <Button size="sm" variant="ghost" onClick={onReturnToStart}><RotateCcw />موضع البداية</Button>
    </div>
  )
}
