import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { strToU8, unzipSync, zipSync } from 'fflate'
import {
  WIRD_APPLICATION_ID,
  WIRD_REQUIRED_TABLES,
  WIRD_SCHEMA_VERSION,
} from '../database/schema-version'

export const WIRD_BACKUP_FORMAT = 'wird-backup'
export const WIRD_BACKUP_VERSION = 1
const MAX_ARCHIVE_SIZE = 256 * 1024 * 1024
const MAX_DATABASE_SIZE = 256 * 1024 * 1024
const MAX_MANIFEST_SIZE = 64 * 1024
const EXPECTED_FILES = new Set(['user.db', 'manifest.json'])

export type BackupManifest = {
  format: typeof WIRD_BACKUP_FORMAT
  backupVersion: typeof WIRD_BACKUP_VERSION
  appVersion: string
  schemaVersion: number
  createdAtUtc: string
  databaseFile: 'user.db'
  databaseSize: number
  sha256: string
}

export type DatabaseValidation = {
  applicationId: number
  schemaVersion: number
  databaseSize: number
}

export class BackupValidationError extends Error {
  constructor(
    readonly code:
      | 'invalid-archive'
      | 'invalid-manifest'
      | 'sha-mismatch'
      | 'invalid-database'
      | 'wrong-application'
      | 'newer-schema'
      | 'rollback-failed',
    message: string,
  ) {
    super(message)
    this.name = 'BackupValidationError'
  }
}

function sqlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

export function vacuumInto(database: DatabaseSync, destination: string): void {
  fs.rmSync(destination, { force: true })
  database.exec(`VACUUM INTO ${sqlString(destination)}`)
}

export function sha256File(filePath: string): string {
  const hash = createHash('sha256')
  const descriptor = fs.openSync(filePath, 'r')
  const buffer = Buffer.allocUnsafe(1024 * 1024)
  try {
    let bytesRead = 0
    do {
      bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, null)
      if (bytesRead > 0) hash.update(buffer.subarray(0, bytesRead))
    } while (bytesRead > 0)
  } finally {
    fs.closeSync(descriptor)
  }
  return hash.digest('hex')
}

export function validateWirdDatabase(
  databasePath: string,
  options: { allowOlderSchema: boolean } = { allowOlderSchema: true },
): DatabaseValidation {
  const databaseSize = fs.statSync(databasePath).size
  if (databaseSize < 1 || databaseSize > MAX_DATABASE_SIZE) {
    throw new BackupValidationError('invalid-database', 'Database size is invalid')
  }
  const database = new DatabaseSync(databasePath, { readOnly: true })
  try {
    const integrityRows = database.prepare('PRAGMA integrity_check').all() as Array<
      Record<string, unknown>
    >
    if (
      integrityRows.length !== 1 ||
      String(Object.values(integrityRows[0] ?? {})[0] ?? '').toLowerCase() !== 'ok'
    ) {
      throw new BackupValidationError('invalid-database', 'SQLite integrity check failed')
    }

    const foreignKeyErrors = database.prepare('PRAGMA foreign_key_check').all()
    if (foreignKeyErrors.length > 0) {
      throw new BackupValidationError('invalid-database', 'SQLite foreign key check failed')
    }

    const tables = new Set(
      (
        database
          .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
          .all() as Array<{ name: string }>
      ).map((row) => row.name),
    )
    if (WIRD_REQUIRED_TABLES.some((table) => !tables.has(table))) {
      throw new BackupValidationError('invalid-database', 'Required Wird tables are missing')
    }

    const application = database.prepare('PRAGMA application_id').get() as {
      application_id: number
    }
    if (application.application_id !== WIRD_APPLICATION_ID) {
      throw new BackupValidationError('wrong-application', 'Database does not belong to Wird')
    }

    const schema = database.prepare('PRAGMA user_version').get() as { user_version: number }
    if (schema.user_version > WIRD_SCHEMA_VERSION) {
      throw new BackupValidationError('newer-schema', 'Backup schema is newer than this app')
    }
    if (!options.allowOlderSchema && schema.user_version !== WIRD_SCHEMA_VERSION) {
      throw new BackupValidationError('invalid-database', 'Database schema version is not current')
    }

    return {
      applicationId: application.application_id,
      schemaVersion: schema.user_version,
      databaseSize,
    }
  } finally {
    database.close()
  }
}

export function createManifest(
  databasePath: string,
  appVersion: string,
  schemaVersion = WIRD_SCHEMA_VERSION,
  createdAt = new Date(),
): BackupManifest {
  return {
    format: WIRD_BACKUP_FORMAT,
    backupVersion: WIRD_BACKUP_VERSION,
    appVersion,
    schemaVersion,
    createdAtUtc: createdAt.toISOString(),
    databaseFile: 'user.db',
    databaseSize: fs.statSync(databasePath).size,
    sha256: sha256File(databasePath),
  }
}

export function writeBackupArchive(
  databasePath: string,
  manifestPath: string,
  outputPath: string,
): void {
  const archive = zipSync(
    {
      'user.db': new Uint8Array(fs.readFileSync(databasePath)),
      'manifest.json': new Uint8Array(fs.readFileSync(manifestPath)),
    },
    { level: 6 },
  )
  fs.writeFileSync(outputPath, archive, { flag: 'wx' })
}

function readManifest(value: Uint8Array): BackupManifest {
  if (value.byteLength < 2 || value.byteLength > MAX_MANIFEST_SIZE) {
    throw new BackupValidationError('invalid-manifest', 'Manifest size is invalid')
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(value))
  } catch {
    throw new BackupValidationError('invalid-manifest', 'Manifest is not valid JSON')
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new BackupValidationError('invalid-manifest', 'Manifest is missing')
  }
  const manifest = parsed as Record<string, unknown>
  if (
    manifest.format !== WIRD_BACKUP_FORMAT ||
    manifest.backupVersion !== WIRD_BACKUP_VERSION ||
    manifest.databaseFile !== 'user.db' ||
    typeof manifest.appVersion !== 'string' ||
    manifest.appVersion.length < 1 ||
    !Number.isInteger(manifest.schemaVersion) ||
    Number(manifest.schemaVersion) < 0 ||
    typeof manifest.createdAtUtc !== 'string' ||
    !manifest.createdAtUtc.endsWith('Z') ||
    Number.isNaN(Date.parse(manifest.createdAtUtc)) ||
    !Number.isSafeInteger(manifest.databaseSize) ||
    Number(manifest.databaseSize) < 1 ||
    typeof manifest.sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(manifest.sha256)
  ) {
    throw new BackupValidationError('invalid-manifest', 'Manifest fields are invalid')
  }
  if (Number(manifest.schemaVersion) > WIRD_SCHEMA_VERSION) {
    throw new BackupValidationError('newer-schema', 'Backup schema is newer than this app')
  }
  return manifest as BackupManifest
}

function inspectZip(bytes: Uint8Array): void {
  if (bytes.byteLength < 22 || bytes.byteLength > MAX_ARCHIVE_SIZE) {
    throw new BackupValidationError('invalid-archive', 'Archive size is invalid')
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const minimum = Math.max(0, bytes.byteLength - 65_557)
  let eocd = -1
  for (let offset = bytes.byteLength - 22; offset >= minimum; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      eocd = offset
      break
    }
  }
  if (eocd < 0) throw new BackupValidationError('invalid-archive', 'ZIP footer is missing')
  const entryCount = view.getUint16(eocd + 10, true)
  const centralSize = view.getUint32(eocd + 12, true)
  const centralOffset = view.getUint32(eocd + 16, true)
  if (entryCount !== 2 || centralOffset + centralSize > eocd) {
    throw new BackupValidationError('invalid-archive', 'ZIP directory is invalid')
  }

  const names = new Set<string>()
  let totalSize = 0
  let offset = centralOffset
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > bytes.byteLength || view.getUint32(offset, true) !== 0x02014b50) {
      throw new BackupValidationError('invalid-archive', 'ZIP entry is invalid')
    }
    const flags = view.getUint16(offset + 8, true)
    const method = view.getUint16(offset + 10, true)
    const uncompressedSize = view.getUint32(offset + 24, true)
    const fileNameLength = view.getUint16(offset + 28, true)
    const extraLength = view.getUint16(offset + 30, true)
    const commentLength = view.getUint16(offset + 32, true)
    if ((flags & 1) !== 0 || (method !== 0 && method !== 8)) {
      throw new BackupValidationError('invalid-archive', 'ZIP encryption or method is unsupported')
    }
    const nameStart = offset + 46
    const nameEnd = nameStart + fileNameLength
    if (nameEnd > bytes.byteLength) {
      throw new BackupValidationError('invalid-archive', 'ZIP filename is invalid')
    }
    const name = new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(nameStart, nameEnd))
    if (!EXPECTED_FILES.has(name) || names.has(name) || name.includes('/') || name.includes('\\')) {
      throw new BackupValidationError('invalid-archive', 'ZIP contains unexpected files')
    }
    const limit = name === 'user.db' ? MAX_DATABASE_SIZE : MAX_MANIFEST_SIZE
    if (uncompressedSize < 1 || uncompressedSize > limit) {
      throw new BackupValidationError('invalid-archive', 'ZIP entry size is invalid')
    }
    names.add(name)
    totalSize += uncompressedSize
    offset = nameEnd + extraLength + commentLength
  }
  if (names.size !== EXPECTED_FILES.size || totalSize > MAX_DATABASE_SIZE + MAX_MANIFEST_SIZE) {
    throw new BackupValidationError('invalid-archive', 'ZIP contents are invalid')
  }
}

export function extractAndValidateBackup(
  archivePath: string,
  extractionDirectory: string,
): { databasePath: string; manifest: BackupManifest; validation: DatabaseValidation } {
  const archive = new Uint8Array(fs.readFileSync(archivePath))
  inspectZip(archive)
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(archive)
  } catch {
    throw new BackupValidationError('invalid-archive', 'Could not decompress backup')
  }
  const names = Object.keys(files)
  if (names.length !== 2 || names.some((name) => !EXPECTED_FILES.has(name))) {
    throw new BackupValidationError('invalid-archive', 'Backup contains unexpected files')
  }
  const databaseBytes = files['user.db']
  const manifestBytes = files['manifest.json']
  if (!databaseBytes || !manifestBytes) {
    throw new BackupValidationError('invalid-archive', 'Backup files are missing')
  }
  const manifest = readManifest(manifestBytes)
  if (databaseBytes.byteLength !== manifest.databaseSize) {
    throw new BackupValidationError('sha-mismatch', 'Database size does not match manifest')
  }
  fs.mkdirSync(extractionDirectory, { recursive: true })
  const databasePath = path.join(extractionDirectory, 'user.db')
  fs.writeFileSync(databasePath, databaseBytes, { flag: 'wx' })
  if (sha256File(databasePath) !== manifest.sha256) {
    throw new BackupValidationError('sha-mismatch', 'Database hash does not match manifest')
  }
  const validation = validateWirdDatabase(databasePath, { allowOlderSchema: true })
  if (validation.schemaVersion !== manifest.schemaVersion) {
    throw new BackupValidationError('invalid-manifest', 'Manifest schema does not match database')
  }
  return { databasePath, manifest, validation }
}

function removeDatabaseSidecars(databasePath: string): void {
  fs.rmSync(`${databasePath}-wal`, { force: true })
  fs.rmSync(`${databasePath}-shm`, { force: true })
}

function removeDatabaseFiles(databasePath: string): void {
  fs.rmSync(databasePath, { force: true })
  removeDatabaseSidecars(databasePath)
}

export async function replaceDatabaseWithRollback(options: {
  currentPath: string
  restoredPath: string
  rescuePath: string
  vacuumCurrent: (rescuePath: string) => void
  closeCurrent: () => void
  openCurrent: () => void
  afterOpen: () => void | Promise<void>
}): Promise<void> {
  const rollbackPath = `${options.currentPath}.rollback`
  let currentClosed = false
  let currentMoved = false
  let restoredOpened = false
  options.vacuumCurrent(options.rescuePath)
  try {
    options.closeCurrent()
    currentClosed = true
    removeDatabaseFiles(rollbackPath)
    removeDatabaseSidecars(options.currentPath)
    fs.renameSync(options.currentPath, rollbackPath)
    currentMoved = true
    fs.renameSync(options.restoredPath, options.currentPath)
    options.openCurrent()
    currentClosed = false
    restoredOpened = true
    validateWirdDatabase(options.currentPath, { allowOlderSchema: false })
    await options.afterOpen()
    fs.rmSync(rollbackPath, { force: true })
    fs.rmSync(options.rescuePath, { force: true })
  } catch (error) {
    try {
      if (restoredOpened || !currentClosed) {
        options.closeCurrent()
        currentClosed = true
      }
      if (currentMoved) {
        removeDatabaseFiles(options.currentPath)
        if (fs.existsSync(rollbackPath)) fs.renameSync(rollbackPath, options.currentPath)
        else fs.copyFileSync(options.rescuePath, options.currentPath)
      }
      if (currentClosed) {
        options.openCurrent()
        currentClosed = false
      }
      validateWirdDatabase(options.currentPath, { allowOlderSchema: false })
      await options.afterOpen()
    } catch (rollbackError) {
      throw new BackupValidationError(
        'rollback-failed',
        `Restore failed and rollback could not be completed: ${String(rollbackError)}`,
      )
    }
    throw error
  } finally {
    fs.rmSync(options.rescuePath, { force: true })
  }
}

export function manifestJson(manifest: BackupManifest): Uint8Array {
  return strToU8(`${JSON.stringify(manifest, null, 2)}\n`)
}
