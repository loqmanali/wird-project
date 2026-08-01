import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'

const fontDirectory = path.resolve('public/qpc-v2')
const manifestPath = path.join(fontDirectory, 'manifest.json')

assert(fs.existsSync(manifestPath), 'QPC V2 manifest is missing')
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
assert.equal(manifest.version, 'QPC V2')
assert.equal(manifest.format, 'WOFF')
assert.equal(manifest.fontCount, 604)
assert.equal(manifest.files.length, 604)

const expectedNames = new Set(Array.from({ length: 604 }, (_, index) => `p${index + 1}.woff`))
const manifestNames = new Set()

for (const entry of manifest.files) {
  assert(Number.isInteger(entry.page) && entry.page >= 1 && entry.page <= 604)
  assert.equal(entry.file, `p${entry.page}.woff`)
  assert(!manifestNames.has(entry.file), `Duplicate manifest entry: ${entry.file}`)
  manifestNames.add(entry.file)

  const filePath = path.join(fontDirectory, entry.file)
  assert(fs.existsSync(filePath), `Missing QPC V2 font: ${entry.file}`)
  const bytes = fs.readFileSync(filePath)
  assert(bytes.length > 0, `Empty QPC V2 font: ${entry.file}`)
  assert.equal(bytes.length, entry.bytes, `Size mismatch: ${entry.file}`)
  const checksum = crypto.createHash('sha256').update(bytes).digest('hex')
  assert.equal(checksum, entry.sha256, `Checksum mismatch: ${entry.file}`)
}

assert.deepEqual(manifestNames, expectedNames, 'QPC V2 page set is incomplete')

const loaderSource = fs.readFileSync('src/components/mushaf/mushaf-page-font.ts', 'utf8')
assert.match(loaderSource, /qpc-v2\/p\$\{pageNumber\}\.woff/)
assert.match(loaderSource, /pageNumber < 1 \|\| pageNumber > 604/)
assert.match(loaderSource, /preloadMushafPageFonts/)

console.log('QPC V2 verification passed')
console.log('Fonts: 604 WOFF files')
console.log('SHA-256 manifest: passed')
console.log('Dynamic loader contract: passed')

