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
    const sessionTable = this.database
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'reading_sessions'")
      .get() as { sql?: string } | undefined
    if (sessionTable?.sql && !sessionTable.sql.includes("'ended_early'")) {
      this.database.exec('PRAGMA foreign_keys = OFF')
      this.database.exec('BEGIN IMMEDIATE')
      try {
        this.database.exec(`
          CREATE TABLE reading_sessions_next (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            plan_id INTEGER NOT NULL,
            scheduled_date TEXT NOT NULL,
            scheduled_time TEXT NOT NULL,
            session_order INTEGER,
            duration_minutes INTEGER NOT NULL,
            postponed_until TEXT,
            notification_shown_at TEXT,
            pre_session_widget_shown_at TEXT,
            pre_session_widget_dismissed_at TEXT,
            started_at TEXT,
            active_started_at TEXT,
            paused_at TEXT,
            active_seconds INTEGER NOT NULL DEFAULT 0 CHECK (active_seconds >= 0),
            completed_at TEXT,
            start_surah INTEGER,
            start_ayah INTEGER,
            start_page INTEGER,
            start_global_ayah INTEGER,
            end_surah INTEGER,
            end_ayah INTEGER,
            end_page INTEGER,
            end_global_ayah INTEGER,
            status TEXT NOT NULL CHECK (status IN ('scheduled', 'in_progress', 'paused', 'completed', 'ended_early', 'skipped')),
            FOREIGN KEY (plan_id) REFERENCES reading_plan(id) ON DELETE CASCADE,
            UNIQUE (plan_id, scheduled_date, scheduled_time)
          );
          INSERT INTO reading_sessions_next (
            id, plan_id, scheduled_date, scheduled_time, session_order, duration_minutes,
            postponed_until, notification_shown_at, pre_session_widget_shown_at,
            pre_session_widget_dismissed_at, started_at, active_started_at, paused_at,
            active_seconds, completed_at, start_surah, start_ayah, start_page,
            start_global_ayah, end_surah, end_ayah, end_page, end_global_ayah, status
          )
          SELECT
            id, plan_id, scheduled_date, scheduled_time, session_order, duration_minutes,
            postponed_until, notification_shown_at, pre_session_widget_shown_at,
            pre_session_widget_dismissed_at, started_at,
            NULL,
            CASE WHEN status = 'in_progress' THEN datetime('now') ELSE NULL END,
            CASE WHEN status = 'completed' AND started_at IS NOT NULL AND completed_at IS NOT NULL
              THEN MAX(0, CAST((julianday(completed_at) - julianday(started_at)) * 86400 AS INTEGER))
              ELSE 0 END,
            completed_at, start_surah, start_ayah, start_page, start_global_ayah,
            end_surah, end_ayah, end_page, end_global_ayah,
            CASE WHEN status = 'in_progress' THEN 'paused' ELSE status END
          FROM reading_sessions;
          DROP TABLE reading_sessions;
          ALTER TABLE reading_sessions_next RENAME TO reading_sessions;
        `)
        this.database.exec('COMMIT')
      } catch (error) {
        this.database.exec('ROLLBACK')
        throw error
      } finally {
        this.database.exec('PRAGMA foreign_keys = ON')
      }
    }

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
    if (!sessionColumns.has('active_started_at')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN active_started_at TEXT')
    }
    if (!sessionColumns.has('paused_at')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN paused_at TEXT')
    }
    if (!sessionColumns.has('active_seconds')) {
      this.database.exec(
        'ALTER TABLE reading_sessions ADD COLUMN active_seconds INTEGER NOT NULL DEFAULT 0',
      )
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
      CREATE INDEX IF NOT EXISTS idx_sessions_plan_date
      ON reading_sessions(plan_id, scheduled_date, scheduled_time);

      CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_logical
      ON reading_sessions(plan_id, scheduled_date, session_order)
      WHERE session_order IS NOT NULL
    `)
  }

  close(): void {
    this.database.close()
  }
}
