import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { DatabaseSync } from 'node:sqlite'
import { XMLParser, XMLValidator } from 'fast-xml-parser'
import { verifyQuranDatabase } from './quran-db-utils.js'

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const textPath = path.join(projectRoot, 'quran-data', 'quran-uthmani.xml')
const metadataPath = path.join(projectRoot, 'quran-data', 'quran-data.xml')
const resourcesDirectory = path.join(projectRoot, 'resources')
const temporaryPath = path.join(resourcesDirectory, 'quran.db.tmp')
const outputPath = path.join(resourcesDirectory, 'quran.db')

function asArray(value) {
  if (value === undefined || value === null) return []
  return Array.isArray(value) ? value : [value]
}

function positiveInteger(value, label) {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) throw new Error(`Invalid ${label}: ${value}`)
  return parsed
}

function boundaryMap(items, getValue, label) {
  const result = new Map()
  for (const item of items) {
    const surah = positiveInteger(item.sura, `${label} surah`)
    const ayah = positiveInteger(item.aya, `${label} ayah`)
    result.set(`${surah}:${ayah}`, getValue(item))
  }
  return result
}

fs.mkdirSync(resourcesDirectory, { recursive: true })
if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath)

let database
try {
  const textXml = fs.readFileSync(textPath, 'utf8')
  const metadataXml = fs.readFileSync(metadataPath, 'utf8')

  for (const [label, xml] of [
    ['quran-uthmani.xml', textXml],
    ['quran-data.xml', metadataXml],
  ]) {
    const validation = XMLValidator.validate(xml)
    if (validation !== true) {
      throw new Error(`${label} is invalid XML: ${validation.err.msg}`)
    }
  }

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    parseAttributeValue: true,
    trimValues: false,
  })
  const textDocument = parser.parse(textXml)
  const metadataDocument = parser.parse(metadataXml)

  const textSurahs = asArray(textDocument.quran?.sura)
  const metadataSurahs = asArray(metadataDocument.quran?.suras?.sura)
  const pageStarts = asArray(metadataDocument.quran?.pages?.page)
  const juzStarts = asArray(metadataDocument.quran?.juzs?.juz)
  const quarterStarts = asArray(metadataDocument.quran?.hizbs?.quarter)

  if (textSurahs.length !== 114 || metadataSurahs.length !== 114) {
    throw new Error('XML must contain exactly 114 surahs')
  }
  if (pageStarts.length !== 604) throw new Error('Metadata must contain exactly 604 pages')
  if (juzStarts.length !== 30) throw new Error('Metadata must contain exactly 30 juz')
  if (quarterStarts.length !== 240) throw new Error('Metadata must contain exactly 240 quarters')
  const expectedTexts = textSurahs.flatMap((surah) =>
    asArray(surah.aya).map((ayah) => ayah.text),
  )

  const pages = boundaryMap(pageStarts, (item) => positiveInteger(item.index, 'page'), 'page')
  const juzs = boundaryMap(juzStarts, (item) => positiveInteger(item.index, 'juz'), 'juz')
  const quarters = boundaryMap(
    quarterStarts,
    (item) => positiveInteger(item.index, 'quarter'),
    'quarter',
  )

  database = new DatabaseSync(temporaryPath)
  database.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = DELETE;
    CREATE TABLE surahs (
      number INTEGER PRIMARY KEY,
      name_ar TEXT NOT NULL,
      ayah_count INTEGER NOT NULL,
      start_global_ayah INTEGER NOT NULL,
      end_global_ayah INTEGER NOT NULL
    );
    CREATE TABLE ayahs (
      global_number INTEGER PRIMARY KEY,
      surah_number INTEGER NOT NULL,
      ayah_number INTEGER NOT NULL,
      text_uthmani TEXT NOT NULL,
      page_number INTEGER NOT NULL,
      juz_number INTEGER NOT NULL,
      hizb_number INTEGER,
      quarter_number INTEGER,
      FOREIGN KEY (surah_number) REFERENCES surahs(number),
      UNIQUE (surah_number, ayah_number)
    );
    CREATE INDEX idx_ayahs_surah ON ayahs(surah_number, ayah_number);
    CREATE INDEX idx_ayahs_page ON ayahs(page_number, global_number);
    CREATE INDEX idx_ayahs_juz ON ayahs(juz_number, global_number);
  `)

  const insertSurah = database.prepare(`
    INSERT INTO surahs (number, name_ar, ayah_count, start_global_ayah, end_global_ayah)
    VALUES (?, ?, ?, ?, ?)
  `)
  const insertAyah = database.prepare(`
    INSERT INTO ayahs (
      global_number, surah_number, ayah_number, text_uthmani,
      page_number, juz_number, hizb_number, quarter_number
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `)

  let globalNumber = 0
  let currentPage = 0
  let currentJuz = 0
  let currentQuarter = 0

  database.exec('BEGIN IMMEDIATE')
  try {
    for (let index = 0; index < textSurahs.length; index += 1) {
      const textSurah = textSurahs[index]
      const metadataSurah = metadataSurahs[index]
      const surahNumber = positiveInteger(textSurah.index, 'surah number')
      const metadataNumber = positiveInteger(metadataSurah.index, 'metadata surah number')
      const ayahs = asArray(textSurah.aya)
      const expectedAyahs = positiveInteger(metadataSurah.ayas, 'ayah count')

      if (surahNumber !== metadataNumber) throw new Error(`Surah order mismatch at ${index + 1}`)
      if (ayahs.length !== expectedAyahs) {
        throw new Error(`Surah ${surahNumber} expected ${expectedAyahs} ayahs, found ${ayahs.length}`)
      }
      if (textSurah.name !== metadataSurah.name) {
        throw new Error(`Surah name mismatch at ${surahNumber}`)
      }

      const startGlobal = globalNumber + 1
      insertSurah.run(
        surahNumber,
        textSurah.name,
        expectedAyahs,
        startGlobal,
        startGlobal + expectedAyahs - 1,
      )

      for (const ayah of ayahs) {
        const ayahNumber = positiveInteger(ayah.index, `ayah number in surah ${surahNumber}`)
        globalNumber += 1
        const key = `${surahNumber}:${ayahNumber}`
        if (pages.has(key)) currentPage = pages.get(key)
        if (juzs.has(key)) currentJuz = juzs.get(key)
        if (quarters.has(key)) currentQuarter = quarters.get(key)
        if (!currentPage || !currentJuz || !currentQuarter) {
          throw new Error(`Missing metadata at ${key}`)
        }
        if (typeof ayah.text !== 'string' || ayah.text.length === 0) {
          throw new Error(`Empty text at ${key}`)
        }

        insertAyah.run(
          globalNumber,
          surahNumber,
          ayahNumber,
          ayah.text,
          currentPage,
          currentJuz,
          Math.ceil(currentQuarter / 4),
          currentQuarter,
        )
      }
    }
    database.exec('COMMIT')
  } catch (error) {
    database.exec('ROLLBACK')
    throw error
  }

  database.close()
  database = undefined

  const report = verifyQuranDatabase(temporaryPath, expectedTexts)
  if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath)
  fs.renameSync(temporaryPath, outputPath)

  console.log('Quran database created successfully')
  console.log('')
  console.log(`Surahs: ${report.surahs}`)
  console.log(`Ayahs: ${report.ayahs}`)
  console.log(`Pages: ${report.pages}`)
  console.log(`Juz: ${report.juz}`)
  console.log(`Output: ${path.relative(projectRoot, outputPath).replaceAll('\\', '/')}`)
} catch (error) {
  database?.close()
  if (fs.existsSync(temporaryPath)) fs.unlinkSync(temporaryPath)
  console.error(error instanceof Error ? error.message : error)
  process.exitCode = 1
}
