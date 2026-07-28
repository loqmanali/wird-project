import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

function assert(condition, message) {
  if (!condition) throw new Error(message)
}

const databasePath = path.resolve('resources/mushaf-layout.db')
assert(fs.existsSync(databasePath), 'mushaf-layout.db is missing')
const db = new DatabaseSync(databasePath, { readOnly: true })
try {
  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM mushaf_pages) AS pages,
        (SELECT COUNT(*) FROM mushaf_lines) AS lines,
        (SELECT COUNT(*) FROM mushaf_words) AS words`,
    )
    .get()
  assert(Number(counts.pages) === 604, 'Expected 604 layout pages')
  assert(Number(counts.lines) === 604 * 15, 'Expected 15 lines for every page')
  assert(Number(counts.words) === 83665, 'Unexpected QCF glyph record count')

  const fontsDirectory = path.resolve('public/quran-fonts/v2')
  for (let page = 1; page <= 604; page += 1) {
    const fontPath = path.join(fontsDirectory, `p${page}.woff2`)
    assert(fs.existsSync(fontPath) && fs.statSync(fontPath).size > 1000, `Missing QCF font p${page}`)
  }

  for (const page of [1, 2, 3, 5, 50, 100, 200, 300, 400, 500, 604]) {
    const lineNumbers = db
      .prepare('SELECT DISTINCT line_number AS line FROM mushaf_words WHERE page_number = ?')
      .all(page)
      .map((row) => Number(row.line))
    assert(lineNumbers.every((line) => line >= 1 && line <= 15), `Invalid line on page ${page}`)
    const ordered = db
      .prepare(
        `SELECT line_number AS line, MIN(id) AS firstId, MAX(id) AS lastId
         FROM mushaf_words WHERE page_number = ? GROUP BY line_number ORDER BY line_number`,
      )
      .all(page)
    assert(ordered.length > 0, `Page ${page} has no words`)
  }

  console.log('Mushaf layout verification passed')
  console.log('')
  console.log(`Pages: ${counts.pages}`)
  console.log(`Lines: ${counts.lines}`)
  console.log(`Glyph records: ${counts.words}`)
  console.log('QCF V2 fonts: 604')
  console.log('Representative pages: passed')
} finally {
  db.close()
}
