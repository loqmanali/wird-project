import { DatabaseSync } from 'node:sqlite'

export type QuranAyah = {
  globalNumber: number
  surahNumber: number
  ayahNumber: number
  text: string
  surahName: string
  page: number
  juz: number
  hizb: number | null
  quarter: number | null
}

type QuranRow = {
  global_number: number
  surah_number: number
  ayah_number: number
  text_uthmani: string
  name_ar: string
  page_number: number
  juz_number: number
  hizb_number: number | null
  quarter_number: number | null
}

const AYAH_SELECT = `
  SELECT
    a.global_number, a.surah_number, a.ayah_number, a.text_uthmani,
    s.name_ar, a.page_number, a.juz_number, a.hizb_number, a.quarter_number
  FROM ayahs a
  JOIN surahs s ON s.number = a.surah_number
`

function mapAyah(row: QuranRow): QuranAyah {
  return {
    globalNumber: Number(row.global_number),
    surahNumber: Number(row.surah_number),
    ayahNumber: Number(row.ayah_number),
    text: row.text_uthmani,
    surahName: row.name_ar,
    page: Number(row.page_number),
    juz: Number(row.juz_number),
    hizb: row.hizb_number === null ? null : Number(row.hizb_number),
    quarter: row.quarter_number === null ? null : Number(row.quarter_number),
  }
}

export class QuranDatabase {
  private readonly database: DatabaseSync

  constructor(databasePath: string) {
    this.database = new DatabaseSync(databasePath, { readOnly: true })
    const integrity = this.database.prepare('PRAGMA integrity_check').get() as {
      integrity_check: string
    }
    if (integrity.integrity_check !== 'ok') throw new Error('Quran database is invalid')
  }

  close(): void {
    this.database.close()
  }

  getSurahs() {
    return this.database
      .prepare(
        `SELECT number, name_ar AS name, ayah_count AS ayahCount,
                start_global_ayah AS startGlobalAyah, end_global_ayah AS endGlobalAyah
         FROM surahs ORDER BY number`,
      )
      .all()
  }

  getPage(page: number): QuranAyah[] {
    return (
      this.database
        .prepare(`${AYAH_SELECT} WHERE a.page_number = ? ORDER BY a.global_number`)
        .all(page) as unknown as QuranRow[]
    ).map(mapAyah)
  }

  getAyah(surah: number, ayah: number): QuranAyah | null {
    const row = this.database
      .prepare(`${AYAH_SELECT} WHERE a.surah_number = ? AND a.ayah_number = ?`)
      .get(surah, ayah) as QuranRow | undefined
    return row ? mapAyah(row) : null
  }

  getAyahByGlobal(globalNumber: number): QuranAyah | null {
    const row = this.database
      .prepare(`${AYAH_SELECT} WHERE a.global_number = ?`)
      .get(globalNumber) as QuranRow | undefined
    return row ? mapAyah(row) : null
  }

  getFirstAyahForPage(page: number): QuranAyah | null {
    const row = this.database
      .prepare(`${AYAH_SELECT} WHERE a.page_number = ? ORDER BY a.global_number LIMIT 1`)
      .get(page) as QuranRow | undefined
    return row ? mapAyah(row) : null
  }

  getNextAyah(globalNumber: number): QuranAyah | null {
    return this.getAyahByGlobal(globalNumber + 1)
  }
}
