import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { QuranDatabase } from '../database/quran-database'
import {
  TAFSIR_REGISTRY,
  TafsirService,
  resolveTafsirDirectory,
  sanitizeTafsirHtml,
  type TafsirId,
} from '../services/tafsir-service'

const projectRoot = path.resolve(__dirname, '..', '..', '..')
const tafsirDirectory = path.join(projectRoot, 'resources', 'tafsir')
const quranPath = path.join(projectRoot, 'resources', 'quran.db')

function service(selected = 'saadi', directory = tafsirDirectory) {
  const quran = new QuranDatabase(quranPath)
  let selectedId = selected
  const tafsir = new TafsirService(directory, quran, () => selectedId, (next) => { selectedId = next })
  return { tafsir, quran, selected: () => selectedId }
}

test('registry contains the five tafsirs in the required order with Saadi as default', () => {
  assert.deepEqual(TAFSIR_REGISTRY.map((item) => item.id), ['saadi', 'muyassar', 'ibn-kathir', 'tabari', 'qurtubi'])
  assert.equal(TAFSIR_REGISTRY.filter((item) => item.isDefault).length, 1)
  assert.equal(TAFSIR_REGISTRY.find((item) => item.isDefault)?.id, 'saadi')
})

test('resource resolver distinguishes development and packaged paths', () => {
  assert.equal(resolveTafsirDirectory({ isPackaged: false, resourcesPath: 'R:\\resources', appPath: 'G:\\Wird' }), path.join('G:\\Wird', 'resources', 'tafsir'))
  assert.equal(resolveTafsirDirectory({ isPackaged: true, resourcesPath: 'R:\\resources', appPath: 'G:\\Wird' }), path.join('R:\\resources', 'tafsir'))
})

test('all source databases share the inspected schema and remain read-only', () => {
  for (const definition of TAFSIR_REGISTRY) {
    const database = new DatabaseSync(path.join(tafsirDirectory, definition.fileName), { readOnly: true })
    const tables = database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'").all() as Array<{ name: string }>
    const columns = database.prepare('PRAGMA table_info(tafsir)').all() as Array<{ name: string }>
    const indexes = database.prepare("SELECT name FROM sqlite_master WHERE type='index'").all()
    assert.deepEqual(tables.map((item) => item.name), ['tafsir'])
    assert.deepEqual(columns.map((item) => item.name), ['ayah_key', 'group_ayah_key', 'from_ayah', 'to_ayah', 'ayah_keys', 'text'])
    assert.equal(indexes.length, 0)
    assert.equal((database.prepare('SELECT COUNT(*) AS count FROM tafsir').get() as { count: number }).count, 6236)
    assert.throws(() => database.exec("UPDATE tafsir SET text='x' WHERE ayah_key='1:1'"))
    database.close()
  }
})

test('discovers all files without opening databases eagerly and caches by tafsir plus ayah', () => {
  const fixture = service()
  try {
    const internal = fixture.tafsir as unknown as { connections: Map<string, DatabaseSync>; cache: Map<string, unknown> }
    assert.equal(internal.connections.size, 0)
    assert.equal(fixture.tafsir.list().filter((item) => item.availability === 'available').length, 5)
    assert.equal(internal.connections.size, 0)
    const saadi = fixture.tafsir.get({ tafsirId: 'saadi', ayahKey: '1:1' })
    const muyassar = fixture.tafsir.get({ tafsirId: 'muyassar', ayahKey: '1:1' })
    assert.ok(saadi?.textPlain)
    assert.ok(muyassar?.textPlain)
    assert.notEqual(saadi?.textPlain, muyassar?.textPlain)
    assert.equal(internal.connections.size, 2)
    assert.equal(internal.cache.size, 2)
  } finally {
    fixture.tafsir.close()
    fixture.quran.close()
  }
})

test('reads a normal ayah from every tafsir and resolves grouped ayahs to the source record', () => {
  const fixture = service()
  try {
    for (const definition of TAFSIR_REGISTRY) {
      const result = fixture.tafsir.get({ tafsirId: definition.id, ayahKey: '1:1' })
      assert.equal(result?.tafsirId, definition.id)
      assert.ok(result?.textPlain.length)
    }
    const grouped = fixture.tafsir.get({ tafsirId: 'ibn-kathir', ayahKey: '2:9' })
    assert.equal(grouped?.sourceAyahKey, '2:8')
    assert.deepEqual(grouped?.coveredAyahKeys, ['2:8', '2:9'])
    assert.equal(grouped?.isGrouped, true)
    assert.ok(grouped?.textPlain.length)
  } finally {
    fixture.tafsir.close()
    fixture.quran.close()
  }
})

test('validates ids and ayah keys and never accepts renderer file paths', () => {
  const fixture = service()
  try {
    assert.throws(() => fixture.tafsir.get({ tafsirId: '../resources/tafsir/ar-tafseer-al-saddi.db', ayahKey: '1:1' }), /Invalid tafsir id/)
    assert.throws(() => fixture.tafsir.get({ tafsirId: 'saadi', ayahKey: '115:1' }), /Invalid ayah key/)
    assert.throws(() => fixture.tafsir.get({ tafsirId: 'saadi', ayahKey: '2:999' }), /Invalid ayah key/)
  } finally {
    fixture.tafsir.close()
    fixture.quran.close()
  }
})

test('sanitizer preserves safe formatting and removes scripts, events, links, media, and styles', () => {
  const clean = sanitizeTafsirHtml(`<p onclick="bad()">نص <strong>آمن</strong><script>alert(1)</script><a href="https://evil.test">رابط</a><img src="https://evil.test/x"><span class="qpc-hafs" style="color:red">آية</span></p>`)
  assert.match(clean.textHtml, /<p>.*<strong>آمن<\/strong>.*رابط.*<span class="qpc-hafs">آية<\/span><\/p>/)
  assert.doesNotMatch(clean.textHtml, /script|onclick|href|img|style=/i)
  assert.match(clean.textPlain, /نص آمن.*رابط.*آية/)
})

test('selection persists and falls back to Saadi or the first available tafsir', () => {
  const fixture = service('not-a-tafsir')
  try {
    assert.equal(fixture.tafsir.getSelected(), 'saadi')
    assert.equal(fixture.tafsir.setSelected('tabari'), 'tabari')
    assert.equal(fixture.selected(), 'tabari')
  } finally {
    fixture.tafsir.close()
    fixture.quran.close()
  }

  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-tafsir-fallback-'))
  fs.copyFileSync(path.join(tafsirDirectory, 'ar-tafsir-muyassar.db'), path.join(temporary, 'ar-tafsir-muyassar.db'))
  const partial = service('qurtubi', temporary)
  try {
    assert.equal(partial.tafsir.getSelected(), 'muyassar')
  } finally {
    partial.tafsir.close()
    partial.quran.close()
    fs.rmSync(temporary, { recursive: true, force: true })
  }
})

test('missing or corrupt tafsir databases do not prevent service construction', () => {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-tafsir-corrupt-'))
  const missing = service('saadi', temporary)
  try {
    assert.equal(missing.tafsir.getSelected(), null)
    assert.equal(missing.tafsir.list().every((item) => item.availability === 'missing'), true)
  } finally {
    missing.tafsir.close()
    missing.quran.close()
  }
  fs.writeFileSync(path.join(temporary, 'ar-tafseer-al-saddi.db'), 'not sqlite')
  const corrupt = service('saadi', temporary)
  try {
    assert.throws(() => corrupt.tafsir.get({ tafsirId: 'saadi', ayahKey: '1:1' }), /تعذر فتح قاعدة بيانات التفسير/)
  } finally {
    corrupt.tafsir.close()
    corrupt.quran.close()
    fs.rmSync(temporary, { recursive: true, force: true })
  }
})

test('reader wiring keeps normal verse selection and opens tafsir from context menu or toolbar', () => {
  const reader = fs.readFileSync(path.join(projectRoot, 'src', 'components', 'reader-view.tsx'), 'utf8')
  const word = fs.readFileSync(path.join(projectRoot, 'src', 'components', 'mushaf', 'mushaf-word.tsx'), 'utf8')
  const toolbar = fs.readFileSync(path.join(projectRoot, 'src', 'components', 'mushaf', 'reading-toolbar.tsx'), 'utf8')

  assert.match(word, /onContextMenu=\{\(event\) => \{\s*event\.preventDefault\(\)\s*onContextSelect\(word\.verseKey\)/)
  assert.match(reader, /if \(tafsirOpen\) setTafsirAyah\(ayah\)/)
  assert.match(reader, /selectedAyah \?\? actionAyah/)
  assert.match(reader, /plan\.progress\.currentSurah, plan\.progress\.currentAyah/)
  assert.match(toolbar, /disabled=\{!tafsirAvailable\}/)
  assert.match(toolbar, /onOpenTafsir\(\)/)
})

test('panel guards rapid requests and constrains previous and next navigation to the current surah', () => {
  const panel = fs.readFileSync(path.join(projectRoot, 'src', 'components', 'tafsir-panel.tsx'), 'utf8')

  assert.match(panel, /const requestId = \+\+requestIdRef\.current/)
  assert.match(panel, /requestId === requestIdRef\.current/)
  assert.match(panel, /nextNumber < 1 \|\| nextNumber > surah\.ayahCount/)
  assert.match(panel, /ayah\.ayahNumber <= 1/)
  assert.match(panel, /ayah\.ayahNumber >= surah\.ayahCount/)
})
