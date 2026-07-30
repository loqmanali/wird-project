import { useMemo, useState } from 'react'
import {
  Bookmark as BookmarkIcon,
  BookmarkPlus,
  BookOpenText,
  ChevronLeft,
  ChevronRight,
  Compass,
  Minus,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Trash2,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SURAHS } from '@/lib/quran-data'

const BOOKMARKS_KEY = 'wird:reader-bookmarks'
const JUZ_START_PAGES = [
  1, 22, 42, 62, 82, 102, 121, 142, 162, 182,
  201, 222, 242, 262, 282, 302, 322, 342, 362, 382,
  402, 422, 442, 462, 482, 502, 522, 542, 562, 582,
]

type ReaderBookmark = {
  id: string
  page: number
  surahNumber: number
  ayahNumber: number
  surahName: string
  createdAt: string
}

function loadBookmarks(): ReaderBookmark[] {
  try {
    const stored = JSON.parse(localStorage.getItem(BOOKMARKS_KEY) ?? '[]') as unknown
    return Array.isArray(stored) ? (stored as ReaderBookmark[]) : []
  } catch {
    return []
  }
}

export function ReadingToolbar({
  page,
  theme,
  surahName,
  surahNumber,
  surahAyahCount,
  currentAyahNumber,
  juz,
  lastPositionPage,
  lastPositionSurah,
  lastPositionAyah,
  onFontChange,
  onToggleTheme,
  onGoToPage,
  onGoToAyah,
}: {
  page: number
  theme: 'light' | 'dark'
  surahName: string
  surahNumber: number | null
  surahAyahCount: number | null
  currentAyahNumber: number | null
  juz: number | null
  lastPositionPage: number
  lastPositionSurah: number
  lastPositionAyah: number
  onFontChange: (change: number) => void
  onToggleTheme: () => void
  onGoToPage: (page: number) => void
  onGoToAyah: (surah: number, ayah: number) => Promise<void>
}) {
  const [pagePickerOpen, setPagePickerOpen] = useState(false)
  const [quickOpen, setQuickOpen] = useState(false)
  const [bookmarksOpen, setBookmarksOpen] = useState(false)
  const [jumpSurah, setJumpSurah] = useState(surahNumber ?? 1)
  const [jumpAyah, setJumpAyah] = useState(currentAyahNumber ?? 1)
  const [jumpPage, setJumpPage] = useState(page)
  const [jumpJuz, setJumpJuz] = useState(juz ?? 1)
  const [bookmarks, setBookmarks] = useState<ReaderBookmark[]>(loadBookmarks)

  const nearbyPages = useMemo(
    () =>
      Array.from(
        { length: 9 },
        (_, index) => Math.max(1, Math.min(604, page - 4 + index)),
      ).filter((value, index, values) => values.indexOf(value) === index),
    [page],
  )
  const selectedSurah = SURAHS[jumpSurah - 1]

  function closePopovers() {
    setPagePickerOpen(false)
    setQuickOpen(false)
    setBookmarksOpen(false)
  }

  function persistBookmarks(next: ReaderBookmark[]) {
    setBookmarks(next)
    localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(next))
  }

  function addBookmark() {
    if (!surahNumber || !currentAyahNumber) return
    const duplicate = bookmarks.some(
      (bookmark) =>
        bookmark.page === page &&
        bookmark.surahNumber === surahNumber &&
        bookmark.ayahNumber === currentAyahNumber,
    )
    if (duplicate) return
    persistBookmarks([
      {
        id: `${Date.now()}-${surahNumber}-${currentAyahNumber}`,
        page,
        surahNumber,
        ayahNumber: currentAyahNumber,
        surahName: surahName.replace(/^سورة\s+/, ''),
        createdAt: new Date().toISOString(),
      },
      ...bookmarks,
    ])
  }

  async function goToAyah() {
    const ayah = Math.max(1, Math.min(selectedSurah?.ayahCount ?? 1, jumpAyah))
    await onGoToAyah(jumpSurah, ayah)
    closePopovers()
  }

  return (
    <div className="reading-toolbar" aria-label="أدوات القراءة">
      <div className="mushaf-toolbar-meta">
        <span className="mushaf-toolbar-surah-icon"><BookOpenText /></span>
        <div>
          <strong>{surahName}</strong>
          <small>
            {surahAyahCount ? `${surahAyahCount} آية` : 'عدد الآيات غير متاح'}
            {juz ? ` · الجزء ${juz}` : ''}
          </small>
        </div>
      </div>

      <div className="page-stepper" aria-label="التنقل بين الصفحات">
        <Button title="الصفحة السابقة" size="icon-sm" variant="ghost" disabled={page <= 1} aria-label="الصفحة السابقة" onClick={() => onGoToPage(page - 1)}><ChevronRight /></Button>
        <Button
          className="page-number-button"
          variant="secondary"
          onClick={() => {
            setPagePickerOpen((open) => !open)
            setQuickOpen(false)
            setBookmarksOpen(false)
          }}
          aria-expanded={pagePickerOpen}
          aria-label="اختيار رقم الصفحة"
        >
          <small>صفحة</small><b>{page}</b>
        </Button>
        <Button title="الصفحة التالية" size="icon-sm" variant="ghost" disabled={page >= 604} aria-label="الصفحة التالية" onClick={() => onGoToPage(page + 1)}><ChevronLeft /></Button>
        {pagePickerOpen && (
          <div className="page-picker" role="dialog" aria-label="اختيار الصفحة">
            <div className="page-picker-grid">
              {nearbyPages.map((number) => (
                <Button
                  key={number}
                  size="sm"
                  variant={number === page ? 'default' : 'ghost'}
                  onClick={() => {
                    onGoToPage(number)
                    closePopovers()
                  }}
                >
                  {number}
                </Button>
              ))}
            </div>
            <div className="page-picker-edges">
              <Button size="sm" variant="outline" onClick={() => { onGoToPage(1); closePopovers() }}>البداية</Button>
              <Button size="sm" variant="outline" onClick={() => { onGoToPage(604); closePopovers() }}>النهاية</Button>
            </div>
          </div>
        )}
      </div>

      <div className="reading-toolbar-actions">
        <Button
          className="toolbar-feature-button"
          size="sm"
          variant="ghost"
          aria-expanded={quickOpen}
          onClick={() => {
            setQuickOpen((open) => !open)
            setBookmarksOpen(false)
            setPagePickerOpen(false)
          }}
        >
          <Compass /> انتقال سريع
        </Button>
        <Button
          className="toolbar-feature-button"
          size="sm"
          variant="ghost"
          aria-expanded={bookmarksOpen}
          onClick={() => {
            setBookmarksOpen((open) => !open)
            setQuickOpen(false)
            setPagePickerOpen(false)
          }}
        >
          <BookmarkIcon /> العلامات
          {bookmarks.length > 0 && <span className="toolbar-count">{bookmarks.length}</span>}
        </Button>
        <div className="toolbar-group">
          <Button title="تكبير الخط" size="icon-sm" variant="ghost" aria-label="تكبير الخط" onClick={() => onFontChange(2)}><Plus /></Button>
          <Button title="تصغير الخط" size="icon-sm" variant="ghost" aria-label="تصغير الخط" onClick={() => onFontChange(-2)}><Minus /></Button>
          <Button title="تبديل المظهر" size="icon-sm" variant="ghost" aria-label="تبديل المظهر" onClick={onToggleTheme}>{theme === 'dark' ? <Sun /> : <Moon />}</Button>
        </div>
      </div>

      {quickOpen && (
        <section className="reader-tool-panel quick-navigation-panel" aria-label="الانتقال السريع">
          <header>
            <div><Compass /><span><strong>الانتقال السريع</strong><small>انتقل دون تغيير تقدم الورد</small></span></div>
            <Button size="icon-sm" variant="ghost" aria-label="إغلاق" onClick={closePopovers}><X /></Button>
          </header>
          <div className="quick-navigation-grid">
            <div className="quick-navigation-field is-wide">
              <label htmlFor="quick-surah">السورة والآية</label>
              <div>
                <select
                  id="quick-surah"
                  value={jumpSurah}
                  onChange={(event) => {
                    const nextSurah = Number(event.target.value)
                    setJumpSurah(nextSurah)
                    setJumpAyah(1)
                  }}
                >
                  {SURAHS.map((surah) => <option key={surah.number} value={surah.number}>{surah.number}. {surah.name}</option>)}
                </select>
                <input
                  aria-label="رقم الآية"
                  inputMode="numeric"
                  value={jumpAyah}
                  onChange={(event) => setJumpAyah(Number(event.target.value.replace(/\D/g, '')) || 1)}
                />
                <Button size="sm" onClick={() => void goToAyah()}>انتقال</Button>
              </div>
            </div>
            <div className="quick-navigation-field">
              <label htmlFor="quick-page">الصفحة</label>
              <div>
                <input id="quick-page" inputMode="numeric" value={jumpPage} onChange={(event) => setJumpPage(Number(event.target.value.replace(/\D/g, '')) || 1)} />
                <Button size="sm" onClick={() => { onGoToPage(Math.max(1, Math.min(604, jumpPage))); closePopovers() }}>انتقال</Button>
              </div>
            </div>
            <div className="quick-navigation-field">
              <label htmlFor="quick-juz">الجزء</label>
              <div>
                <select id="quick-juz" value={jumpJuz} onChange={(event) => setJumpJuz(Number(event.target.value))}>
                  {JUZ_START_PAGES.map((_, index) => <option key={index + 1} value={index + 1}>الجزء {index + 1}</option>)}
                </select>
                <Button size="sm" onClick={() => { onGoToPage(JUZ_START_PAGES[jumpJuz - 1]); closePopovers() }}>انتقال</Button>
              </div>
            </div>
          </div>
          <Button className="quick-last-position" variant="outline" onClick={() => { void onGoToAyah(lastPositionSurah, lastPositionAyah); closePopovers() }}>
            <RotateCcw /> آخر موضع في الورد <b>صفحة {lastPositionPage}</b>
          </Button>
        </section>
      )}

      {bookmarksOpen && (
        <section className="reader-tool-panel bookmarks-panel" aria-label="العلامات المرجعية">
          <header>
            <div><BookmarkIcon /><span><strong>العلامات المرجعية</strong><small>محفوظة بشكل مستقل عن تقدم الورد</small></span></div>
            <Button size="icon-sm" variant="ghost" aria-label="إغلاق" onClick={closePopovers}><X /></Button>
          </header>
          <Button className="bookmark-add-button" variant="outline" onClick={addBookmark} disabled={!surahNumber || !currentAyahNumber}>
            <BookmarkPlus /> حفظ الموضع الحالي
          </Button>
          <div className="bookmarks-list">
            {bookmarks.length === 0 ? (
              <p className="bookmarks-empty">لا توجد علامات محفوظة بعد.</p>
            ) : bookmarks.map((bookmark) => (
              <article key={bookmark.id}>
                <button type="button" onClick={() => { void onGoToAyah(bookmark.surahNumber, bookmark.ayahNumber); closePopovers() }}>
                  <strong>سورة {bookmark.surahName}</strong>
                  <span>الآية {bookmark.ayahNumber} · الصفحة {bookmark.page}</span>
                </button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label="حذف العلامة"
                  onClick={() => persistBookmarks(bookmarks.filter((item) => item.id !== bookmark.id))}
                >
                  <Trash2 />
                </Button>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
