import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { USER_DATABASE_SCHEMA, USER_DATABASE_SEED } from './schema'
import { WIRD_APPLICATION_ID, WIRD_SCHEMA_VERSION } from './schema-version'

const SPIRITUAL_MESSAGES = [
  { type: 'verse', surah: 13, start: 28, end: 28, occasion: 'app_open' },
  { type: 'hadith', text: 'أحب الأعمال إلى الله أدومها وإن قل.', narrator: 'عائشة رضي الله عنها', source: 'صحيح البخاري', reference: '6464', grade: 'صحيح', reviewUrl: 'https://sunnah.com/bukhari:6464', occasion: 'app_open,session_ended_early' },
  { type: 'encouragement', text: 'خطوة صغيرة اليوم تصنع وردًا ثابتًا غدًا.', source: 'رسالة من وِرد', occasion: 'app_open' },
  { type: 'verse', surah: 73, start: 4, end: 4, occasion: 'before_session' },
  { type: 'dua', text: 'اللهم أعني على ذكرك وشكرك وحسن عبادتك.', source: 'سنن أبي داود', reference: '1522 — صحيح', reviewUrl: 'https://sunnah.com/abudawud:1522', occasion: 'before_session' },
  { type: 'hadith', text: 'من قرأ حرفًا من كتاب الله فله به حسنة، والحسنة بعشر أمثالها.', narrator: 'عبد الله بن مسعود رضي الله عنه', source: 'سنن الترمذي', reference: '2910', grade: 'صحيح', reviewUrl: 'https://sunnah.com/tirmidhi:2910', occasion: 'before_session' },
  { type: 'verse', surah: 16, start: 98, end: 98, occasion: 'session_start' },
  { type: 'hadith', text: 'الماهر بالقرآن مع السفرة الكرام البررة، والذي يقرأ القرآن ويتتعتع فيه وهو عليه شاق له أجران.', narrator: 'عائشة رضي الله عنها', source: 'صحيح مسلم', reference: '798', grade: 'صحيح', reviewUrl: 'https://sunnah.com/muslim:798a', occasion: 'session_start' },
  { type: 'encouragement', text: 'استحضر نيتك، واجعل هذه الدقائق خالصة لله.', source: 'رسالة من وِرد', occasion: 'session_start' },
  { type: 'verse', surah: 35, start: 29, end: 30, occasion: 'session_completed' },
  { type: 'hadith', text: 'اقرؤوا القرآن؛ فإنه يأتي يوم القيامة شفيعًا لأصحابه.', narrator: 'أبو أمامة الباهلي رضي الله عنه', source: 'صحيح مسلم', reference: '804', grade: 'صحيح', reviewUrl: 'https://sunnah.com/muslim:804a', occasion: 'session_completed' },
  { type: 'encouragement', text: 'تقبل الله منك، تم حفظ تقدمك بنجاح.', source: 'رسالة من وِرد', occasion: 'session_completed' },
  { type: 'verse', surah: 2, start: 286, end: 286, occasion: 'session_ended_early' },
  { type: 'encouragement', text: 'تم حفظ ما قرأته، والقليل المستمر خير من الانقطاع.', source: 'رسالة من وِرد', occasion: 'session_ended_early' },
  { type: 'verse', surah: 18, start: 24, end: 24, occasion: 'session_missed' },
  { type: 'verse', surah: 94, start: 5, end: 6, occasion: 'session_missed' },
  { type: 'encouragement', text: 'لا بأس، يمكنك العودة الآن أو إعادة جدولة جلستك.', source: 'رسالة من وِرد', occasion: 'session_missed' },
  { type: 'verse', surah: 54, start: 17, end: 17, occasion: 'weekly_summary' },
  { type: 'hadith', text: 'تعاهدوا القرآن؛ فوالذي نفسي بيده لهو أشد تفصيًا من الإبل في عقلها.', narrator: 'أبو موسى الأشعري رضي الله عنه', source: 'صحيح البخاري', reference: '5033', grade: 'صحيح', reviewUrl: 'https://sunnah.com/bukhari:5033', occasion: 'weekly_summary' },
  { type: 'encouragement', text: 'استمرارك هذا الأسبوع أهم من الرقم وحده.', source: 'رسالة من وِرد', occasion: 'weekly_summary' },
  { type: 'verse', surah: 20, start: 114, end: 114, occasion: 'surah_completed' },
  { type: 'hadith', text: 'يقال لصاحب القرآن: اقرأ وارتق ورتل كما كنت ترتل في الدنيا، فإن منزلتك عند آخر آية تقرؤها.', narrator: 'عبد الله بن عمرو رضي الله عنهما', source: 'سنن أبي داود', reference: '1464', grade: 'حسن صحيح', reviewUrl: 'https://sunnah.com/abudawud:1464', occasion: 'surah_completed' },
  { type: 'encouragement', text: 'ما شاء الله، أتممت سورة جديدة.', source: 'رسالة من وِرد', occasion: 'surah_completed' },
  { type: 'verse', surah: 2, start: 121, end: 121, occasion: 'quran_completed' },
  { type: 'hadith', text: 'إن لله أهلين من الناس: أهل القرآن، أهل الله وخاصته.', narrator: 'أنس بن مالك رضي الله عنه', source: 'سنن ابن ماجه', reference: '215', grade: 'صحيح', reviewUrl: 'https://sunnah.com/ibnmajah:215', occasion: 'quran_completed' },
  { type: 'encouragement', text: 'ما شاء الله، أتممت ختمة كاملة. تقبل الله منك وجعل القرآن نورًا لقلبك.', source: 'رسالة من وِرد', occasion: 'quran_completed' },
] as const

export class UserDatabase {
  private connection: DatabaseSync | null = null

  constructor(readonly databasePath: string) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true })
    this.open()
  }

  get database(): DatabaseSync {
    if (!this.connection) throw new Error('User database is closed')
    return this.connection
  }

  reopen(): void {
    if (this.connection) throw new Error('User database is already open')
    this.open()
  }

  private open(): void {
    const database = new DatabaseSync(this.databasePath)
    const identity = database.prepare('PRAGMA application_id').get() as {
      application_id: number
    }
    if (identity.application_id !== 0 && identity.application_id !== WIRD_APPLICATION_ID) {
      database.close()
      throw new Error('Database does not belong to Wird')
    }
    this.connection = database
    this.database.exec(USER_DATABASE_SCHEMA)
    this.migrate()
    this.database.exec(USER_DATABASE_SEED)
    this.database.exec(`PRAGMA application_id = ${WIRD_APPLICATION_ID}`)
    this.database.exec(`PRAGMA user_version = ${WIRD_SCHEMA_VERSION}`)
    this.seedSpiritualMessages()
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
    if (!sessionColumns.has('reading_time_id')) {
      this.database.exec('ALTER TABLE reading_sessions ADD COLUMN reading_time_id INTEGER')
    }

    const readingTimeColumns = new Set(
      (
        this.database.prepare('PRAGMA table_info(reading_times)').all() as Array<{
          name: string
        }>
      ).map((column) => column.name),
    )
    if (!readingTimeColumns.has('name')) {
      this.database.exec('ALTER TABLE reading_times ADD COLUMN name TEXT')
    }
    if (!readingTimeColumns.has('repeat_days')) {
      this.database.exec('ALTER TABLE reading_times ADD COLUMN repeat_days TEXT')
    }
    if (!readingTimeColumns.has('is_enabled')) {
      this.database.exec(
        'ALTER TABLE reading_times ADD COLUMN is_enabled INTEGER NOT NULL DEFAULT 1',
      )
    }
    if (!readingTimeColumns.has('disabled_at_utc')) {
      this.database.exec('ALTER TABLE reading_times ADD COLUMN disabled_at_utc TEXT')
    }
    this.database.exec(`
      UPDATE reading_times
      SET name = 'جلسة الورد ' || session_order
      WHERE name IS NULL OR trim(name) = '';

      UPDATE reading_times
      SET repeat_days = (
        SELECT repeat_days FROM reading_plan WHERE reading_plan.id = reading_times.plan_id
      )
      WHERE repeat_days IS NULL;

      UPDATE reading_sessions
      SET reading_time_id = (
        SELECT reading_times.id
        FROM reading_times
        WHERE reading_times.plan_id = reading_sessions.plan_id
          AND reading_times.session_order = reading_sessions.session_order
      )
      WHERE reading_time_id IS NULL AND session_order IS NOT NULL;
    `)

    const settingsColumns = new Set(
      (
        this.database.prepare('PRAGMA table_info(settings)').all() as Array<{ name: string }>
      ).map((column) => column.name),
    )
    if (!settingsColumns.has('mushaf_zoom')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN mushaf_zoom INTEGER NOT NULL DEFAULT 100',
      )
    }
    if (!settingsColumns.has('reader_page_mode')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN reader_page_mode TEXT NOT NULL DEFAULT 'auto'",
      )
    }
    if (!settingsColumns.has('reader_fit_mode')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN reader_fit_mode TEXT NOT NULL DEFAULT 'height'",
      )
    }
    this.database.exec('UPDATE settings SET mushaf_zoom = 80 WHERE mushaf_zoom < 80')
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
    if (!settingsColumns.has('spiritual_audio_enabled')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN spiritual_audio_enabled INTEGER NOT NULL DEFAULT 1',
      )
    }
    if (!settingsColumns.has('spiritual_messages_enabled')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN spiritual_messages_enabled INTEGER NOT NULL DEFAULT 1',
      )
    }
    if (!settingsColumns.has('smart_suggestions_enabled')) {
      this.database.exec(
        'ALTER TABLE settings ADD COLUMN smart_suggestions_enabled INTEGER NOT NULL DEFAULT 1',
      )
    }
    if (!settingsColumns.has('selected_tafsir_id')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN selected_tafsir_id TEXT NOT NULL DEFAULT 'saadi'",
      )
    }
    if (!settingsColumns.has('spiritual_content_mode')) {
      this.database.exec(
        "ALTER TABLE settings ADD COLUMN spiritual_content_mode TEXT NOT NULL DEFAULT 'all'",
      )
    }
    const spiritualStateColumns = new Set(
      (
        this.database.prepare('PRAGMA table_info(spiritual_message_state)').all() as Array<{
          name: string
        }>
      ).map((column) => column.name),
    )
    if (!spiritualStateColumns.has('last_missed_session_id')) {
      this.database.exec(
        'ALTER TABLE spiritual_message_state ADD COLUMN last_missed_session_id INTEGER',
      )
    }

    this.database.exec(`
      CREATE INDEX IF NOT EXISTS idx_sessions_plan_date
      ON reading_sessions(plan_id, scheduled_date, scheduled_time);

      CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_logical
      ON reading_sessions(plan_id, scheduled_date, session_order)
      WHERE session_order IS NOT NULL;

      CREATE INDEX IF NOT EXISTS idx_sessions_reading_time
      ON reading_sessions(reading_time_id, scheduled_date, status);
    `)
  }

  private seedSpiritualMessages(): void {
    const count = this.database
      .prepare('SELECT COUNT(*) AS count FROM spiritual_messages')
      .get() as { count: number }
    if (Number(count.count) > 0) return
    const insert = this.database.prepare(
      `INSERT INTO spiritual_messages (
        type, text, source, reference, occasion, enabled,
        surah_number, ayah_start, ayah_end, narrator, grade, review_url
      ) VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
    )
    this.database.exec('BEGIN IMMEDIATE')
    try {
      for (const message of SPIRITUAL_MESSAGES) {
        insert.run(
          message.type,
          'text' in message ? message.text : null,
          'source' in message ? message.source : null,
          'reference' in message ? message.reference : null,
          message.occasion,
          'surah' in message ? message.surah : null,
          'start' in message ? message.start : null,
          'end' in message ? message.end : null,
          'narrator' in message ? message.narrator : null,
          'grade' in message ? message.grade : null,
          'reviewUrl' in message ? message.reviewUrl : null,
        )
      }
      this.database.exec('COMMIT')
    } catch (error) {
      this.database.exec('ROLLBACK')
      throw error
    }
  }

  close(): void {
    this.connection?.close()
    this.connection = null
  }
}
