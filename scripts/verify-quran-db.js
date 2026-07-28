import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { XMLParser } from 'fast-xml-parser'
import { verifyQuranDatabase } from './quran-db-utils.js'

const projectRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)))
const databasePath = path.join(projectRoot, 'resources', 'quran.db')
const textPath = path.join(projectRoot, 'quran-data', 'quran-uthmani.xml')

if (!fs.existsSync(databasePath)) {
  console.error('resources/quran.db does not exist. Run npm run quran:build first.')
  process.exitCode = 1
} else {
  try {
    const parser = new XMLParser({
      ignoreAttributes: false,
      attributeNamePrefix: '',
      parseAttributeValue: true,
      trimValues: false,
    })
    const document = parser.parse(fs.readFileSync(textPath, 'utf8'))
    const surahs = Array.isArray(document.quran.sura)
      ? document.quran.sura
      : [document.quran.sura]
    const expectedTexts = surahs.flatMap((surah) => {
      const ayahs = Array.isArray(surah.aya) ? surah.aya : [surah.aya]
      return ayahs.map((ayah) => ayah.text)
    })
    const report = verifyQuranDatabase(databasePath, expectedTexts)
    console.log('Quran database verification passed')
    console.log('')
    console.log(`Surahs: ${report.surahs}`)
    console.log(`Ayahs: ${report.ayahs}`)
    console.log(`Pages: ${report.pages}`)
    console.log(`Juz: ${report.juz}`)
    console.log('Text unchanged: yes')
  } catch (error) {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  }
}
