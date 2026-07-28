import { DatabaseSync } from 'node:sqlite'

export function verifyQuranDatabase(databasePath, expectedTexts) {
  const db = new DatabaseSync(databasePath, { readOnly: true })

  try {
    const scalar = (sql) => Number(db.prepare(sql).get().value)
    const surahs = scalar('SELECT COUNT(*) AS value FROM surahs')
    const ayahs = scalar('SELECT COUNT(*) AS value FROM ayahs')
    const pages = scalar('SELECT COUNT(DISTINCT page_number) AS value FROM ayahs')
    const juz = scalar('SELECT COUNT(DISTINCT juz_number) AS value FROM ayahs')

    if (surahs !== 114) throw new Error(`Expected 114 surahs, found ${surahs}`)
    if (ayahs !== 6236) throw new Error(`Expected 6236 ayahs, found ${ayahs}`)
    if (pages !== 604) throw new Error(`Expected 604 pages, found ${pages}`)
    if (juz !== 30) throw new Error(`Expected 30 juz, found ${juz}`)

    const duplicateSurahs = scalar(
      'SELECT COUNT(*) AS value FROM (SELECT number FROM surahs GROUP BY number HAVING COUNT(*) > 1)',
    )
    const duplicateAyahs = scalar(
      'SELECT COUNT(*) AS value FROM (SELECT surah_number, ayah_number FROM ayahs GROUP BY surah_number, ayah_number HAVING COUNT(*) > 1)',
    )
    const invalidText = scalar(
      "SELECT COUNT(*) AS value FROM ayahs WHERE text_uthmani IS NULL OR text_uthmani = ''",
    )
    const invalidPages = scalar(
      'SELECT COUNT(*) AS value FROM ayahs WHERE page_number < 1 OR page_number > 604',
    )
    const invalidJuz = scalar(
      'SELECT COUNT(*) AS value FROM ayahs WHERE juz_number < 1 OR juz_number > 30',
    )

    if (duplicateSurahs) throw new Error('Duplicate surahs found')
    if (duplicateAyahs) throw new Error('Duplicate ayahs found')
    if (invalidText) throw new Error('Empty Quran text found')
    if (invalidPages) throw new Error('Invalid page metadata found')
    if (invalidJuz) throw new Error('Invalid juz metadata found')

    const range = db
      .prepare(
        'SELECT MIN(global_number) AS first, MAX(global_number) AS last, COUNT(DISTINCT global_number) AS count FROM ayahs',
      )
      .get()
    if (Number(range.first) !== 1 || Number(range.last) !== 6236 || Number(range.count) !== 6236) {
      throw new Error('A gap exists in global_number')
    }

    const first = db
      .prepare('SELECT surah_number, ayah_number FROM ayahs WHERE global_number = 1')
      .get()
    const last = db
      .prepare('SELECT surah_number, ayah_number FROM ayahs WHERE global_number = 6236')
      .get()
    if (Number(first.surah_number) !== 1 || Number(first.ayah_number) !== 1) {
      throw new Error('The first ayah is not 1:1')
    }
    if (Number(last.surah_number) !== 114 || Number(last.ayah_number) !== 6) {
      throw new Error('The last ayah is not 114:6')
    }

    const integrity = db.prepare('PRAGMA integrity_check').get()
    if (integrity.integrity_check !== 'ok') throw new Error('SQLite integrity_check failed')

    const foreignKeyErrors = db.prepare('PRAGMA foreign_key_check').all()
    if (foreignKeyErrors.length) throw new Error('SQLite foreign_key_check failed')

    if (expectedTexts) {
      const storedTexts = db
        .prepare('SELECT text_uthmani FROM ayahs ORDER BY global_number')
        .all()
        .map((row) => row.text_uthmani)
      if (storedTexts.length !== expectedTexts.length) {
        throw new Error('Quran text comparison count failed')
      }
      for (let index = 0; index < expectedTexts.length; index += 1) {
        if (storedTexts[index] !== expectedTexts[index]) {
          throw new Error(`Quran text changed at global ayah ${index + 1}`)
        }
      }
    }

    return { surahs, ayahs, pages, juz }
  } finally {
    db.close()
  }
}
