import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { USER_DATABASE_SCHEMA } from './schema'

export class UserDatabase {
  readonly database: DatabaseSync

  constructor(databasePath: string) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true })
    this.database = new DatabaseSync(databasePath)
    this.database.exec(USER_DATABASE_SCHEMA)
    this.migrate()
  }

  private migrate(): void {
    const sessionColumns = new Set(
      (
        this.database.prepare('PRAGMA table_info(reading_sessions)').all() as Array<{
          name: string
        }>
      ).map((column) => column.name),
    )
    if (!sessionColumns.has('session_order')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN session_order INTEGER')
    }
    if (!sessionColumns.has('postponed_until')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN postponed_until TEXT')
    }
    if (!sessionColumns.has('notification_shown_at')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN notification_shown_at TEXT')
    }
    if (!sessionColumns.has('pre_session_widget_shown_at')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN pre_session_widget_shown_at TEXT')
    }
    if (!sessionColumns.has('pre_session_widget_dismissed_at')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN pre_session_widget_dismissed_at TEXT')
    }

    const settingsColumns = new Set(
      (
        this.database.prepare('PRAGMA table_info(settings)').all() as Array<{ name: string }>
      ).map((column) => column.name),
    )
    if (!settingsColumns.has('startup_enabled')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN startup_enabled INTEGER NOT NULL DEFAULT 0',
      )
    }
    if (!settingsColumns.has('notifications_enabled')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN notifications_enabled INTEGER NOT NULL DEFAULT 1',
      )
    }
    if (!settingsColumns.has('close_behavior')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN close_behavior TEXT NOT NULL DEFAULT 'tray'",
      )
    }
    if (!settingsColumns.has('pre_session_widget_enabled')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN pre_session_widget_enabled INTEGER NOT NULL DEFAULT 1',
      )
    }

    this.database.exec(`
      CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_logical
      ON reading_sessions(plan_id, scheduled_date, session_order)
      WHERE session_order IS NOT NULL
    `)
  }

  close(): void {
    this.database.close()
  }
}
