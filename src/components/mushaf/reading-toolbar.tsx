import { ChevronLeft, ChevronRight, Eye, EyeOff, Minus, Moon, Plus, RotateCcw, Sun, Volume2, VolumeX } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { toArabicDigits } from '@/components/ornaments'

export function ReadingToolbar({ page, theme, showNumbers, soundEnabled, surahName, surahAyahCount, juz, onFontChange, onToggleTheme, onToggleNumbers, onToggleSound, onGoToPage, onReturnToStart }: {
  page: number
  theme: 'light' | 'dark'
  showNumbers: boolean
  soundEnabled: boolean
  surahName: string
  surahAyahCount: number | null
  juz: number | null
  onFontChange: (change: number) => void
  onToggleTheme: () => void
  onToggleNumbers: () => void
  onToggleSound: () => void
  onGoToPage: (page: number) => void
  onReturnToStart: () => void
}) {
  const [pickerOpen, setPickerOpen] = useState(false)
  const nearbyPages = Array.from(
    { length: 9 },
    (_, index) => Math.max(1, Math.min(604, page - 4 + index)),
  ).filter((value, index, values) => values.indexOf(value) === index)
  return (
    <div className="reading-toolbar" aria-label="أدوات القراءة">
      <div className="mushaf-toolbar-meta">
        <strong>{surahName}</strong>
        <span>{surahAyahCount ? `${toArabicDigits(surahAyahCount)} آية` : '—'}</span>
        {juz && <span>الجزء {toArabicDigits(juz)}</span>}
      </div>
      <div className="page-stepper" aria-label="التنقل بين الصفحات">
        <Button title="الصفحة السابقة" size="icon-sm" variant="ghost" disabled={page <= 1} aria-label="الصفحة السابقة" onClick={() => onGoToPage(page - 1)}><ChevronRight /></Button>
        <Button className="page-number-button" variant="secondary" onClick={() => setPickerOpen((open) => !open)} aria-expanded={pickerOpen} aria-label="اختيار رقم الصفحة">
          <small>صفحة</small><b>{toArabicDigits(page)}</b>
        </Button>
        <Button title="الصفحة التالية" size="icon-sm" variant="ghost" disabled={page >= 604} aria-label="الصفحة التالية" onClick={() => onGoToPage(page + 1)}><ChevronLeft /></Button>
        {pickerOpen && (
          <div className="page-picker" role="dialog" aria-label="اختيار الصفحة">
            <div className="page-picker-grid">
              {nearbyPages.map((number) => (
                <Button
                  key={number}
                  size="sm"
                  variant={number === page ? 'default' : 'ghost'}
                  onClick={() => {
                    onGoToPage(number)
                    setPickerOpen(false)
                  }}
                >
                  {toArabicDigits(number)}
                </Button>
              ))}
            </div>
            <div className="page-picker-edges">
              <Button size="sm" variant="outline" onClick={() => { onGoToPage(1); setPickerOpen(false) }}>البداية</Button>
              <Button size="sm" variant="outline" onClick={() => { onGoToPage(604); setPickerOpen(false) }}>النهاية</Button>
            </div>
          </div>
        )}
      </div>
      <div className="reading-toolbar-actions">
        <div className="toolbar-group">
          <Button title="تكبير الخط" size="icon-sm" variant="ghost" aria-label="تكبير الخط" onClick={() => onFontChange(2)}><Plus /></Button>
          <Button title="تصغير الخط" size="icon-sm" variant="ghost" aria-label="تصغير الخط" onClick={() => onFontChange(-2)}><Minus /></Button>
          <Button title="تبديل المظهر" size="icon-sm" variant="ghost" aria-label="تبديل المظهر" onClick={onToggleTheme}>{theme === 'dark' ? <Sun /> : <Moon />}</Button>
          <Button title="إظهار أو إخفاء أرقام الآيات" size="icon-sm" variant="ghost" aria-label="إظهار أو إخفاء أرقام الآيات" onClick={onToggleNumbers}>{showNumbers ? <Eye /> : <EyeOff />}</Button>
          <Button title={soundEnabled ? 'إيقاف صوت الصفحات' : 'تشغيل صوت الصفحات'} size="icon-sm" variant="ghost" aria-label="صوت تقليب الصفحات" onClick={onToggleSound}>{soundEnabled ? <Volume2 /> : <VolumeX />}</Button>
        </div>
        <Button size="sm" variant="ghost" onClick={onReturnToStart}><RotateCcw />موضع البداية</Button>
      </div>
    </div>
  )
}
import { useState } from 'react'
