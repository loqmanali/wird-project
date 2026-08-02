export const READER_BOOKMARKS_KEY = 'wird:reader-bookmarks'

export type ReaderBookmark = {
  id: string
  page: number
  surahNumber: number
  ayahNumber: number
  surahName: string
  createdAt: string
}

export function bookmarkVerseKey(bookmark: Pick<ReaderBookmark, 'surahNumber' | 'ayahNumber'>): string {
  return `${bookmark.surahNumber}:${bookmark.ayahNumber}`
}

export function loadReaderBookmarks(): ReaderBookmark[] {
  try {
    const stored = JSON.parse(localStorage.getItem(READER_BOOKMARKS_KEY) ?? '[]') as unknown
    if (!Array.isArray(stored)) return []
    return stored.filter((value): value is ReaderBookmark => {
      if (!value || typeof value !== 'object') return false
      const bookmark = value as Partial<ReaderBookmark>
      return (
        typeof bookmark.id === 'string' &&
        Number.isInteger(bookmark.page) &&
        Number.isInteger(bookmark.surahNumber) &&
        Number.isInteger(bookmark.ayahNumber) &&
        typeof bookmark.surahName === 'string'
      )
    })
  } catch {
    return []
  }
}

export function saveReaderBookmarks(bookmarks: ReaderBookmark[]): void {
  localStorage.setItem(READER_BOOKMARKS_KEY, JSON.stringify(bookmarks))
}
