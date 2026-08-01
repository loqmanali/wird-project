import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const fontDirectory = path.resolve('public/qpc-v2')
const manifestPath = path.join(fontDirectory, 'manifest.json')

const files = Array.from({ length: 604 }, (_, index) => {
  const page = index + 1
  const file = `p${page}.woff`
  const filePath = path.join(fontDirectory, file)
  if (!fs.existsSync(filePath)) throw new Error(`Missing QPC V2 font: ${file}`)
  const bytes = fs.readFileSync(filePath)
  if (bytes.length === 0) throw new Error(`Empty QPC V2 font: ${file}`)
  return {
    page,
    file,
    bytes: bytes.length,
    sha256: crypto.createHash('sha256').update(bytes).digest('hex'),
  }
})

const manifest = {
  resource: 'QPC V2 Font',
  version: 'QPC V2',
  format: 'WOFF',
  fontCount: files.length,
  source: {
    name: 'Quranic Universal Library (QUL)',
    developer: 'Tarteel',
    url: 'https://qul.tarteel.ai/resources/font/249',
  },
  originalDeveloper: 'King Fahd Complex for the Printing of the Holy Quran',
  calligraphyBasis: 'Usman Taha',
  addedToProject: '2026-08-01',
  files,
}

fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
console.log(`QPC V2 manifest written: ${files.length} SHA-256 checksums`)

