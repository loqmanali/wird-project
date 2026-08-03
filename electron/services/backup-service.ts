import { app, BrowserWindow, dialog } from 'electron'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import type { UserDatabase } from '../database/user-database'
import {
  BackupValidationError,
  createManifest,
  extractAndValidateBackup,
  manifestJson,
  replaceDatabaseWithRollback,
  validateWirdDatabase,
  vacuumInto,
  writeBackupArchive,
} from './backup-core'

export type BackupActionResult =
  | { status: 'cancelled' }
  | { status: 'success'; title: string; message: string }
  | { status: 'error'; title: string; message: string }

type BackupServiceOptions = {
  databasePath: string
  getDatabase: () => UserDatabase
  getWindow: () => BrowserWindow | null
  pauseServices: () => void | Promise<void>
  afterDatabaseOpen: () => void | Promise<void>
  resumeServicesAfterFailure: () => void | Promise<void>
  scheduleRestart: () => void
}

function backupFileName(date = new Date()): string {
  const datePart = [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map((value, index) => String(value).padStart(index === 0 ? 4 : 2, '0'))
    .join('-')
  const timePart = `${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}`
  return `Wird-Backup-${datePart}-${timePart}.wirdbackup`
}

function errorResult(error: unknown): BackupActionResult {
  if (error instanceof BackupValidationError) {
    if (error.code === 'sha-mismatch') {
      return {
        status: 'error',
        title: 'تعذر استعادة النسخة الاحتياطية',
        message: 'ملف النسخة لا يطابق بصمة السلامة المحفوظة، وقد يكون تالفًا أو تم تعديله. لم يتم إجراء أي تغيير على بياناتك الحالية.',
      }
    }
    if (error.code === 'newer-schema') {
      return {
        status: 'error',
        title: 'تعذر استعادة النسخة الاحتياطية',
        message: 'هذه النسخة أُنشئت بواسطة إصدار أحدث من وِرد. حدّث التطبيق ثم حاول مرة أخرى.',
      }
    }
    if (error.code === 'wrong-application') {
      return {
        status: 'error',
        title: 'تعذر استعادة النسخة الاحتياطية',
        message: 'قاعدة البيانات الموجودة في النسخة ليست خاصة بتطبيق وِرد. لم يتم تعديل بياناتك الحالية.',
      }
    }
    if (error.code === 'rollback-failed') {
      return {
        status: 'error',
        title: 'تعذر إكمال الاستعادة الآمنة',
        message: 'فشلت الاستعادة وتعذر إكمال الرجوع التلقائي. أعد تشغيل وِرد قبل إجراء أي تعديل آخر.',
      }
    }
  }
  return {
    status: 'error',
    title: 'تعذر استعادة النسخة الاحتياطية',
    message: 'النسخة الاحتياطية غير صالحة أو تالفة. لم يتم إجراء أي تغيير على بياناتك الحالية.',
  }
}

function commitBackupFile(pendingPath: string, outputPath: string): void {
  const previousPath = `${pendingPath}.previous`
  const hadPrevious = fs.existsSync(outputPath)

  if (hadPrevious) fs.renameSync(outputPath, previousPath)

  try {
    fs.renameSync(pendingPath, outputPath)
  } catch (error) {
    if (hadPrevious && fs.existsSync(previousPath)) fs.renameSync(previousPath, outputPath)
    throw error
  }

  try {
    fs.rmSync(previousPath, { force: true })
  } catch {
    // The new backup is already committed. Keeping a hidden predecessor is safer
    // than reporting failure or risking the newly written archive.
  }
}

export class BackupService {
  private busy = false

  constructor(private readonly options: BackupServiceOptions) {}

  async create(): Promise<BackupActionResult> {
    if (this.busy) {
      return { status: 'error', title: 'العملية قيد التنفيذ', message: 'انتظر حتى تنتهي العملية الحالية.' }
    }
    const saveOptions = {
      title: 'حفظ نسخة وِرد الاحتياطية',
      defaultPath: path.join(app.getPath('documents'), backupFileName()),
      filters: [{ name: 'نسخة وِرد الاحتياطية', extensions: ['wirdbackup'] }],
      properties: ['showOverwriteConfirmation' as const, 'createDirectory' as const],
    }
    const owner = this.options.getWindow()
    const selection = owner
      ? await dialog.showSaveDialog(owner, saveOptions)
      : await dialog.showSaveDialog(saveOptions)
    if (selection.canceled || !selection.filePath) return { status: 'cancelled' }

    this.busy = true
    let tempDirectory: string | null = null
    const outputPath = selection.filePath.toLowerCase().endsWith('.wirdbackup')
      ? selection.filePath
      : `${selection.filePath}.wirdbackup`
    const pendingOutput = path.join(
      path.dirname(outputPath),
      `.${path.basename(outputPath)}.${process.pid}.${Date.now()}.tmp`,
    )
    try {
      tempDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'wird-backup-'))
      const snapshotPath = path.join(tempDirectory, 'user.db')
      const manifestPath = path.join(tempDirectory, 'manifest.json')
      const current = this.options.getDatabase()
      vacuumInto(current.database, snapshotPath)
      const validation = validateWirdDatabase(snapshotPath, { allowOlderSchema: false })
      const manifest = createManifest(snapshotPath, app.getVersion(), validation.schemaVersion)
      fs.writeFileSync(manifestPath, manifestJson(manifest), { flag: 'wx' })
      writeBackupArchive(snapshotPath, manifestPath, pendingOutput)
      commitBackupFile(pendingOutput, outputPath)
      return {
        status: 'success',
        title: 'تم إنشاء النسخة الاحتياطية',
        message: 'حُفظت بيانات وِرد وتحققت سلامة قاعدة البيانات بنجاح.',
      }
    } catch {
      fs.rmSync(pendingOutput, { force: true })
      return {
        status: 'error',
        title: 'تعذر إنشاء النسخة الاحتياطية',
        message: 'لم يتم إنشاء ملف غير مكتمل. اختر موقعًا آخر وحاول مرة أخرى.',
      }
    } finally {
      if (tempDirectory) fs.rmSync(tempDirectory, { recursive: true, force: true })
      this.busy = false
    }
  }

  async restore(): Promise<BackupActionResult> {
    if (this.busy) {
      return { status: 'error', title: 'العملية قيد التنفيذ', message: 'انتظر حتى تنتهي العملية الحالية.' }
    }
    const openOptions = {
      title: 'اختيار نسخة وِرد الاحتياطية',
      filters: [{ name: 'نسخة وِرد الاحتياطية', extensions: ['wirdbackup'] }],
      properties: ['openFile' as const],
    }
    const owner = this.options.getWindow()
    const selection = owner
      ? await dialog.showOpenDialog(owner, openOptions)
      : await dialog.showOpenDialog(openOptions)
    if (selection.canceled || selection.filePaths.length !== 1) return { status: 'cancelled' }

    this.busy = true
    let restoreDirectory: string | null = null
    let servicesPaused = false
    try {
      restoreDirectory = fs.mkdtempSync(
        path.join(path.dirname(this.options.databasePath), '.wird-restore-'),
      )
      const extractionDirectory = path.join(restoreDirectory, 'extracted')
      const rescuePath = path.join(restoreDirectory, 'rescue.db')
      const prepared = extractAndValidateBackup(selection.filePaths[0], extractionDirectory)
      await this.options.pauseServices()
      servicesPaused = true
      const current = this.options.getDatabase()
      await replaceDatabaseWithRollback({
        currentPath: this.options.databasePath,
        restoredPath: prepared.databasePath,
        rescuePath,
        vacuumCurrent: (destination) => vacuumInto(current.database, destination),
        closeCurrent: () => current.close(),
        openCurrent: () => current.reopen(),
        afterOpen: this.options.afterDatabaseOpen,
      })
      this.options.scheduleRestart()
      return {
        status: 'success',
        title: 'تمت الاستعادة بنجاح',
        message: 'تمت استعادة بيانات وِرد بنجاح، وسيعاد تشغيل التطبيق الآن.',
      }
    } catch (error) {
      if (servicesPaused) {
        await Promise.resolve(this.options.resumeServicesAfterFailure()).catch(() => undefined)
      }
      return errorResult(error)
    } finally {
      if (restoreDirectory) fs.rmSync(restoreDirectory, { recursive: true, force: true })
      this.busy = false
    }
  }
}
