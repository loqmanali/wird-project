import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const API_BASE = 'https://api.quran.com/api/v4'
const FONT_BASE = 'https://verses.quran.foundation/fonts/quran/hafs/v2/woff2'
const databasePath = path.resolve('resources/mushaf-layout.db')
const temporaryDatabasePath = `${databasePath}.tmp`
const fontsDirectory = path.resolve('public/quran-fonts/v2')
const sourceFile = path.resolve('resources/MUSHAF_LAYOUT_SOURCE.md')

fs.mkdirSync(fontsDirectory, { recursive: true })
fs.rmSync(temporaryDatabasePath, { force: true })

async function fetchJson(url, attempts = 4) {
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    const response = await fetch(url)
    if (response.ok) return response.json()
    if (attempt === attempts) throw new Error(`Request failed ${response.status}: ${url}`)
    await new Promise((resolve) => setTimeout(resolve, attempt * 500))
  }
}

async function fetchPage(pageNumber) {
  const verses = []
  let resultPage = 1
  do {
    const url =
      `${API_BASE}/verses/by_page/${pageNumber}?words=true&` +
      'word_fields=code_v2,text_qpc_hafs,line_number,page_number&per_page=50&' +
      `page=${resultPage}`
    const payload = await fetchJson(url)
    verses.push(...payload.verses)
    resultPage = payload.pagination.next_page
  } while (resultPage)
  return { pageNumber, verses }
}

async function downloadFont(pageNumber) {
  const destination = path.join(fontsDirectory, `p${pageNumber}.woff2`)
  if (fs.existsSync(destination) && fs.statSync(destination).size > 1000) return
  const response = await fetch(`${FONT_BASE}/p${pageNumber}.woff2`)
  if (!response.ok) throw new Error(`Missing QCF font p${pageNumber}: ${response.status}`)
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length < 1000) throw new Error(`Invalid QCF font p${pageNumber}`)
  fs.writeFileSync(destination, bytes)
}

async function mapConcurrent(items, concurrency, task) {
  let cursor = 0
  const workers = Array.from({ length: concurrency }, async () => {
    while (cursor < items.length) {
      const index = cursor
      cursor += 1
      await task(items[index], index)
    }
  })
  await Promise.all(workers)
}

const db = new DatabaseSync(temporaryDatabasePath)
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = NORMAL;

  CREATE TABLE mushaf_pages (
    page_number INTEGER PRIMARY KEY,
    line_count INTEGER NOT NULL,
    font_file TEXT NOT NULL
  );

  CREATE TABLE mushaf_lines (
    page_number INTEGER NOT NULL,
    line_number INTEGER NOT NULL,
    line_type TEXT NOT NULL CHECK (line_type IN ('normal', 'centered', 'surah-header', 'bismillah')),
    surah_number INTEGER,
    surah_name TEXT,
    PRIMARY KEY (page_number, line_number),
    FOREIGN KEY (page_number) REFERENCES mushaf_pages(page_number)
  );

  CREATE TABLE mushaf_words (
    id INTEGER PRIMARY KEY,
    verse_key TEXT NOT NULL,
    surah_number INTEGER NOT NULL,
    ayah_number INTEGER NOT NULL,
    word_position INTEGER NOT NULL,
    page_number INTEGER NOT NULL,
    line_number INTEGER NOT NULL,
    char_type TEXT NOT NULL,
    code_v2 TEXT NOT NULL,
    text_fallback TEXT,
    UNIQUE (verse_key, word_position)
  );

  CREATE INDEX idx_mushaf_words_page_line
  ON mushaf_words(page_number, line_number, id);

  CREATE INDEX idx_mushaf_words_verse
  ON mushaf_words(verse_key, word_position);
`)

const insertPage = db.prepare(
  'INSERT INTO mushaf_pages (page_number, line_count, font_file) VALUES (?, 15, ?)',
)
const insertLine = db.prepare(
  `INSERT INTO mushaf_lines
   (page_number, line_number, line_type, surah_number, surah_name)
   VALUES (?, ?, ?, ?, ?)`,
)
const updateLine = db.prepare(
  `UPDATE mushaf_lines SET line_type = ?, surah_number = ?, surah_name = ?
   WHERE page_number = ? AND line_number = ?`,
)
const insertWord = db.prepare(
  `INSERT INTO mushaf_words
   (id, verse_key, surah_number, ayah_number, word_position, page_number,
    line_number, char_type, code_v2, text_fallback)
   VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
)

const pageNumbers = Array.from({ length: 604 }, (_, index) => index + 1)
let wordCount = 0

try {
  await mapConcurrent(pageNumbers, 8, downloadFont)
  const downloadedPages = new Map()
  await mapConcurrent(pageNumbers, 6, async (pageNumber) => {
    downloadedPages.set(pageNumber, await fetchPage(pageNumber))
    if (pageNumber % 50 === 0) console.log(`Fetched layout page ${pageNumber}/604`)
  })

  db.exec('BEGIN IMMEDIATE')
  for (const pageNumber of pageNumbers) {
    const { verses } = downloadedPages.get(pageNumber)
    insertPage.run(pageNumber, `quran-fonts/v2/p${pageNumber}.woff2`)
    for (let line = 1; line <= 15; line += 1) {
      insertLine.run(pageNumber, line, pageNumber === 1 ? 'centered' : 'normal', null, null)
    }

    for (const verse of verses) {
      const [surahNumber, ayahNumber] = verse.verse_key.split(':').map(Number)
      if (ayahNumber === 1 && verse.words.length) {
        const firstLine = Number(verse.words[0].line_number)
        if (pageNumber === 1 && surahNumber === 1) {
          updateLine.run('surah-header', surahNumber, 'الفاتحة', pageNumber, 1)
        } else {
          const hasBismillah = surahNumber !== 9
          const headerLine = firstLine - (hasBismillah ? 2 : 1)
          if (headerLine >= 1) {
            updateLine.run('surah-header', surahNumber, null, pageNumber, headerLine)
          }
          if (hasBismillah && firstLine - 1 >= 1) {
            updateLine.run('bismillah', surahNumber, null, pageNumber, firstLine - 1)
          }
        }
      }

      for (const word of verse.words) {
        insertWord.run(
          Number(word.id),
          verse.verse_key,
          surahNumber,
          ayahNumber,
          Number(word.position),
          pageNumber,
          Number(word.line_number),
          word.char_type_name,
          word.code_v2,
          word.text_qpc_hafs,
        )
        wordCount += 1
      }
    }
  }
  db.exec('COMMIT')
  db.exec('PRAGMA optimize')
  db.close()
  fs.rmSync(databasePath, { force: true })
  fs.renameSync(temporaryDatabasePath, databasePath)
  fs.writeFileSync(
    sourceFile,
    `# Mushaf layout source

- Word layout: Quran.com API v4 (\`${API_BASE}\`), Mushaf 1 / QCF V2.
- Fonts: Quran Foundation QCF V2 CDN (\`${FONT_BASE}\`).
- Generated: ${new Date().toISOString()}
- Pages: 604
- Words and verse-end glyphs: ${wordCount}
- Runtime network access: none

The QCF data is used only for page rendering. \`resources/quran.db\` remains the
source of truth for ayah text, reading progress, searching, and session logic.
`,
    'utf8',
  )
  console.log(`Mushaf layout built: ${wordCount} glyph records, 604 pages, 604 fonts`)
} catch (error) {
  try {
    db.exec('ROLLBACK')
  } catch {}
  db.close()
  fs.rmSync(temporaryDatabasePath, { force: true })
  throw error
}
