import { DatabaseSync } from 'node:sqlite'

function assertPage(value: unknown): number {
  if (!Number.isInteger(value) || Number(value) < 1 || Number(value) > 604) {
    throw new Error('Invalid Mushaf page')
  }
  return Number(value)
}

export class MushafLayoutDatabase {
  private readonly database: DatabaseSync

  constructor(databasePath: string) {
    this.database = new DatabaseSync(databasePath, { readOnly: true })
    const pageCount = Number(
      (this.database.prepare('SELECT COUNT(*) AS count FROM mushaf_pages').get() as { count: number })
        .count,
    )
    if (pageCount !== 604) throw new Error('Mushaf layout database is incomplete')
  }

  getPageLayout(pageValue: unknown) {
    const pageNumber = assertPage(pageValue)
    const page = this.database
      .prepare(
        `SELECT page_number AS pageNumber, line_count AS lineCount,
                font_file AS fontFile
         FROM mushaf_pages WHERE page_number = ?`,
      )
      .get(pageNumber) as { pageNumber: number; lineCount: number; fontFile: string }
    const lines = this.database
      .prepare(
        `SELECT page_number AS pageNumber, line_number AS lineNumber,
                line_type AS lineType, surah_number AS surahNumber
         FROM mushaf_lines WHERE page_number = ? ORDER BY line_number`,
      )
      .all(pageNumber) as Array<Record<string, unknown>>
    const words = this.database
      .prepare(
        `SELECT id, verse_key AS verseKey, surah_number AS surahNumber,
                ayah_number AS ayahNumber, word_position AS wordPosition,
                line_number AS lineNumber, char_type AS charType,
                code_v2 AS codeV2, text_fallback AS fallbackText
         FROM mushaf_words WHERE page_number = ?
         ORDER BY line_number, id`,
      )
      .all(pageNumber) as Array<Record<string, unknown>>
    return {
      ...page,
      fontFile: `qpc-v2/p${pageNumber}.woff`,
      fontName: `QPCV2-Page-${pageNumber}`,
      lines: lines.map((line) => ({
        lineNumber: Number(line.lineNumber),
        lineType: line.lineType,
        surahNumber: line.surahNumber === null ? null : Number(line.surahNumber),
        words: words.filter((word) => Number(word.lineNumber) === Number(line.lineNumber)),
      })),
    }
  }

  getPagesLayout(pagesValue: unknown) {
    if (!Array.isArray(pagesValue) || pagesValue.length < 1 || pagesValue.length > 2) {
      throw new Error('One or two Mushaf pages are required')
    }
    const pages = [...new Set(pagesValue.map(assertPage))]
    return pages.map((page) => this.getPageLayout(page))
  }

  close(): void {
    this.database.close()
  }
}
