import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { UserDatabase } from '../database/user-database'
import { WIRD_APPLICATION_ID, WIRD_SCHEMA_VERSION } from '../database/schema-version'
import {
  BackupValidationError,
  createManifest,
  extractAndValidateBackup,
  manifestJson,
  replaceDatabaseWithRollback,
  sha256File,
  validateWirdDatabase,
  vacuumInto,
  writeBackupArchive,
} from '../services/backup-core'

function temporaryDirectory(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'wird-backup-test-'))
}

function createUserDatabase(directory: string, name = 'user.db'): UserDatabase {
  return new UserDatabase(path.join(directory, name))
}

function archiveDatabase(databasePath: string, archivePath: string, schemaVersion = WIRD_SCHEMA_VERSION) {
  const manifest = createManifest(databasePath, 'test-version', schemaVersion)
  const manifestPath = path.join(path.dirname(archivePath), `${path.basename(archivePath)}.json`)
  fs.writeFileSync(manifestPath, manifestJson(manifest))
  writeBackupArchive(databasePath, manifestPath, archivePath)
  return manifest
}

function seedUserData(database: UserDatabase, theme: 'light' | 'dark'): void {
  const db = database.database
  db.prepare(
    `INSERT INTO reading_plan (
      id, start_type, start_surah, start_ayah, start_page, sessions_per_day,
      repeat_mode, repeat_days, active, created_at, updated_at
    ) VALUES (1, 'quran', 1, 1, 1, 1, 'daily', '[0,1,2,3,4,5,6]', 1, ?, ?)`,
  ).run('2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')
  db.prepare(
    `INSERT INTO reading_times (id, plan_id, session_order, start_time, duration_minutes)
     VALUES (1, 1, 1, '12:00', 5)`,
  ).run()
  db.prepare(
    `INSERT INTO reading_progress (
      plan_id, current_surah, current_ayah, current_page, current_global_ayah, updated_at
    ) VALUES (1, 2, 10, 3, 17, ?)`,
  ).run('2026-01-01T00:00:00.000Z')
  db.prepare(
    `INSERT INTO reading_sessions (
      id, plan_id, scheduled_date, scheduled_time, session_order, duration_minutes,
      active_seconds, status, start_page, start_global_ayah
    ) VALUES (1, 1, '2026-01-01', '12:00', 1, 5, 0, 'scheduled', 3, 17)`,
  ).run()
  db.prepare(
    `INSERT INTO reader_state (
      session_id, page, selected_global_ayah, scroll_position, updated_at
    ) VALUES (1, 3, 17, 120, ?)`,
  ).run('2026-01-01T00:00:00.000Z')
  db.prepare("UPDATE settings SET theme = ?, mushaf_zoom = 130, reader_page_mode = 'single', reader_fit_mode = 'custom', selected_tafsir_id = 'qurtubi' WHERE id = 1").run(theme)
}

function expectBackupError(code: BackupValidationError['code'], action: () => unknown): void {
  assert.throws(action, (error: unknown) => {
    assert.ok(error instanceof BackupValidationError)
    assert.equal(error.code, code)
    return true
  })
}

test('opens and migrates a legacy database that predates mushaf zoom', () => {
  const directory = temporaryDirectory()
  const databasePath = path.join(directory, 'legacy.db')
  let migrated: UserDatabase | undefined
  try {
    const legacy = new DatabaseSync(databasePath)
    legacy.exec(`
      CREATE TABLE settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        theme TEXT NOT NULL DEFAULT 'light',
        quran_font_size INTEGER NOT NULL DEFAULT 28,
        show_ayah_numbers INTEGER NOT NULL DEFAULT 1,
        last_opened_page INTEGER NOT NULL DEFAULT 1
      );
      INSERT INTO settings (
        id, theme, quran_font_size, show_ayah_numbers, last_opened_page
      ) VALUES (1, 'dark', 32, 1, 12);
    `)
    legacy.close()

    migrated = new UserDatabase(databasePath)
    const settings = migrated.database
      .prepare('SELECT theme, quran_font_size, mushaf_zoom, reader_page_mode, reader_fit_mode, last_opened_page FROM settings WHERE id = 1')
      .get() as Record<string, string | number>
    assert.equal(settings.theme, 'dark')
    assert.equal(settings.quran_font_size, 32)
    assert.equal(settings.mushaf_zoom, 100)
    assert.equal(settings.reader_page_mode, 'auto')
    assert.equal(settings.reader_fit_mode, 'height')
    assert.equal(settings.last_opened_page, 12)
    migrated.close()
    migrated = undefined
  } finally {
    migrated?.close()
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('creates a valid archive with user.db, manifest, hash, and healthy SQLite checks', () => {
  const directory = temporaryDirectory()
  try {
    const current = createUserDatabase(directory, 'current.db')
    seedUserData(current, 'dark')
    const snapshot = path.join(directory, 'snapshot.db')
    vacuumInto(current.database, snapshot)
    current.close()
    const archive = path.join(directory, 'valid.wirdbackup')
    const manifest = archiveDatabase(snapshot, archive)

    const entries = unzipSync(new Uint8Array(fs.readFileSync(archive)))
    assert.deepEqual(Object.keys(entries).sort(), ['manifest.json', 'user.db'])
    assert.equal(manifest.sha256, sha256File(snapshot))
    assert.equal(manifest.databaseSize, fs.statSync(snapshot).size)

    const prepared = extractAndValidateBackup(archive, path.join(directory, 'extracted'))
    assert.equal(prepared.validation.applicationId, WIRD_APPLICATION_ID)
    assert.equal(prepared.validation.schemaVersion, WIRD_SCHEMA_VERSION)
    assert.equal(prepared.manifest.sha256, sha256File(prepared.databasePath))
    const archived = new DatabaseSync(prepared.databasePath, { readOnly: true })
    assert.ok(archived.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='smart_suggestions'").get())
    assert.equal((archived.prepare('SELECT smart_suggestions_enabled AS enabled FROM settings WHERE id=1').get() as { enabled: number }).enabled, 1)
    assert.equal((archived.prepare('SELECT selected_tafsir_id AS id FROM settings WHERE id=1').get() as { id: string }).id, 'qurtubi')
    const archivedReader = archived.prepare('SELECT reader_page_mode AS pageMode, reader_fit_mode AS fitMode FROM settings WHERE id=1').get() as { pageMode: string; fitMode: string }
    assert.equal(archivedReader.pageMode, 'single')
    assert.equal(archivedReader.fitMode, 'custom')
    archived.close()
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('rejects a backup whose database no longer matches its SHA-256', () => {
  const directory = temporaryDirectory()
  try {
    const database = createUserDatabase(directory)
    database.close()
    const originalManifest = createManifest(database.databasePath, 'test')
    const bytes = fs.readFileSync(database.databasePath)
    bytes[bytes.length - 1] ^= 0xff
    const archive = path.join(directory, 'tampered.wirdbackup')
    fs.writeFileSync(
      archive,
      zipSync({
        'user.db': new Uint8Array(bytes),
        'manifest.json': manifestJson(originalManifest),
      }),
    )
    expectBackupError('sha-mismatch', () =>
      extractAndValidateBackup(archive, path.join(directory, 'extract')),
    )
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('rejects missing, invalid, and unexpected archive entries', () => {
  const directory = temporaryDirectory()
  try {
    const database = createUserDatabase(directory)
    database.close()
    const databaseBytes = new Uint8Array(fs.readFileSync(database.databasePath))
    const missingManifest = path.join(directory, 'missing.wirdbackup')
    fs.writeFileSync(missingManifest, zipSync({ 'user.db': databaseBytes }))
    expectBackupError('invalid-archive', () =>
      extractAndValidateBackup(missingManifest, path.join(directory, 'missing-extract')),
    )

    const invalidManifest = path.join(directory, 'invalid.wirdbackup')
    fs.writeFileSync(
      invalidManifest,
      zipSync({ 'user.db': databaseBytes, 'manifest.json': strToU8('{}') }),
    )
    expectBackupError('invalid-manifest', () =>
      extractAndValidateBackup(invalidManifest, path.join(directory, 'invalid-extract')),
    )

    const traversal = path.join(directory, 'traversal.wirdbackup')
    fs.writeFileSync(
      traversal,
      zipSync({
        'user.db': databaseBytes,
        'manifest.json': manifestJson(createManifest(database.databasePath, 'test')),
        '../outside.txt': strToU8('blocked'),
      }),
    )
    expectBackupError('invalid-archive', () =>
      extractAndValidateBackup(traversal, path.join(directory, 'traversal-extract')),
    )
    assert.equal(fs.existsSync(path.join(directory, 'outside.txt')), false)
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('rejects a database that is not identified as Wird', () => {
  const directory = temporaryDirectory()
  try {
    const database = createUserDatabase(directory)
    database.close()
    const writable = new DatabaseSync(database.databasePath)
    writable.exec('PRAGMA application_id = 12345')
    writable.close()
    const archive = path.join(directory, 'foreign.wirdbackup')
    archiveDatabase(database.databasePath, archive)
    expectBackupError('wrong-application', () =>
      extractAndValidateBackup(archive, path.join(directory, 'extract')),
    )
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('rejects a schema newer than the supported application schema', () => {
  const directory = temporaryDirectory()
  try {
    const database = createUserDatabase(directory)
    database.database.exec(`PRAGMA user_version = ${WIRD_SCHEMA_VERSION + 1}`)
    database.close()
    const archive = path.join(directory, 'newer.wirdbackup')
    archiveDatabase(database.databasePath, archive, WIRD_SCHEMA_VERSION + 1)
    expectBackupError('newer-schema', () =>
      extractAndValidateBackup(archive, path.join(directory, 'extract')),
    )
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('restores valid data, migrates an older schema, creates rollback, and runs rescheduling', async () => {
  const directory = temporaryDirectory()
  try {
    const current = createUserDatabase(directory, 'user.db')
    const restored = createUserDatabase(directory, 'restored.db')
    seedUserData(restored, 'dark')
    restored.database.exec('PRAGMA user_version = 0')
    restored.close()
    const currentPath = current.databasePath
    const rescuePath = path.join(directory, 'rescue.db')
    let afterOpenCalls = 0

    await replaceDatabaseWithRollback({
      currentPath,
      restoredPath: path.join(directory, 'restored.db'),
      rescuePath,
      vacuumCurrent: (destination) => vacuumInto(current.database, destination),
      closeCurrent: () => {
        current.close()
        fs.writeFileSync(`${currentPath}-wal`, 'stale-wal')
        fs.writeFileSync(`${currentPath}-shm`, 'stale-shm')
      },
      openCurrent: () => current.reopen(),
      afterOpen: () => {
        afterOpenCalls += 1
        assert.equal(fs.existsSync(`${currentPath}.rollback`), true)
      },
    })

    assert.equal(afterOpenCalls, 1)
    assert.equal(fs.existsSync(`${currentPath}.rollback`), false)
    assert.equal(fs.existsSync(rescuePath), false)
    const schema = current.database.prepare('PRAGMA user_version').get() as { user_version: number }
    assert.equal(schema.user_version, WIRD_SCHEMA_VERSION)
    assert.equal(
      (current.database.prepare('SELECT theme FROM settings WHERE id = 1').get() as { theme: string }).theme,
      'dark',
    )
    assert.equal(
      (current.database.prepare('SELECT COUNT(*) AS count FROM reading_plan').get() as { count: number }).count,
      1,
    )
    assert.equal(
      (current.database.prepare('SELECT COUNT(*) AS count FROM reading_sessions').get() as { count: number }).count,
      1,
    )
    assert.equal(
      (current.database.prepare('SELECT current_page AS page FROM reading_progress').get() as { page: number }).page,
      3,
    )
    assert.ok(current.database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='smart_suggestions'").get())
    assert.equal((current.database.prepare('SELECT smart_suggestions_enabled AS enabled FROM settings WHERE id=1').get() as { enabled: number }).enabled, 1)
    assert.equal((current.database.prepare('SELECT selected_tafsir_id AS id FROM settings WHERE id=1').get() as { id: string }).id, 'qurtubi')
    const restoredReader = current.database.prepare('SELECT reader_page_mode AS pageMode, reader_fit_mode AS fitMode FROM settings WHERE id=1').get() as { pageMode: string; fitMode: string }
    assert.equal(restoredReader.pageMode, 'single')
    assert.equal(restoredReader.fitMode, 'custom')
    current.close()
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('automatically restores rollback when a post-replacement step fails', async () => {
  const directory = temporaryDirectory()
  try {
    const current = createUserDatabase(directory, 'user.db')
    current.database.prepare("UPDATE settings SET theme = 'light' WHERE id = 1").run()
    const restored = createUserDatabase(directory, 'restored.db')
    restored.database.prepare("UPDATE settings SET theme = 'dark' WHERE id = 1").run()
    restored.close()
    const rescuePath = path.join(directory, 'rescue.db')
    let afterOpenCalls = 0

    await assert.rejects(
      replaceDatabaseWithRollback({
        currentPath: current.databasePath,
        restoredPath: path.join(directory, 'restored.db'),
        rescuePath,
        vacuumCurrent: (destination) => vacuumInto(current.database, destination),
        closeCurrent: () => current.close(),
        openCurrent: () => current.reopen(),
        afterOpen: () => {
          afterOpenCalls += 1
          if (afterOpenCalls === 1) {
            assert.equal(fs.existsSync(`${current.databasePath}.rollback`), true)
            assert.equal(fs.existsSync(rescuePath), true)
            throw new Error('Injected scheduling failure')
          }
        },
      }),
      /Injected scheduling failure/,
    )

    assert.equal(afterOpenCalls, 2)
    assert.equal(fs.existsSync(`${current.databasePath}.rollback`), false)
    assert.equal(
      (current.database.prepare('SELECT theme FROM settings WHERE id = 1').get() as { theme: string }).theme,
      'light',
    )
    validateWirdDatabase(current.databasePath, { allowOlderSchema: false })
    current.close()
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
})

test('backup operations never modify quran.db', () => {
  const quranPath = path.resolve('resources', 'quran.db')
  if (!fs.existsSync(quranPath)) return
  const before = createHash('sha256').update(fs.readFileSync(quranPath)).digest('hex')
  const directory = temporaryDirectory()
  try {
    const database = createUserDatabase(directory)
    const snapshot = path.join(directory, 'snapshot.db')
    vacuumInto(database.database, snapshot)
    database.close()
    validateWirdDatabase(snapshot)
  } finally {
    fs.rmSync(directory, { recursive: true, force: true })
  }
  const after = createHash('sha256').update(fs.readFileSync(quranPath)).digest('hex')
  assert.equal(after, before)
})
