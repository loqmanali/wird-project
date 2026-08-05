export const USER_DATABASE_SCHEMA = `
  PRAGMA foreign_keys = ON;
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS reading_plan (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    start_type TEXT NOT NULL CHECK (start_type IN ('quran', 'page', 'ayah')),
    start_surah INTEGER,
    start_ayah INTEGER,
    start_page INTEGER,
    sessions_per_day INTEGER NOT NULL CHECK (sessions_per_day BETWEEN 1 AND 5),
    repeat_mode TEXT NOT NULL CHECK (repeat_mode IN ('daily', 'custom')),
    repeat_days TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reading_times (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    session_order INTEGER NOT NULL,
    name TEXT,
    start_time TEXT NOT NULL,
    duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
    repeat_days TEXT,
    is_enabled INTEGER NOT NULL DEFAULT 1 CHECK (is_enabled IN (0, 1)),
    disabled_at_utc TEXT,
    FOREIGN KEY (plan_id) REFERENCES reading_plan(id) ON DELETE CASCADE,
    UNIQUE (plan_id, session_order)
  );

  CREATE TABLE IF NOT EXISTS reading_progress (
    plan_id INTEGER PRIMARY KEY,
    current_surah INTEGER NOT NULL,
    current_ayah INTEGER NOT NULL,
    current_page INTEGER NOT NULL,
    current_global_ayah INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (plan_id) REFERENCES reading_plan(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reading_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    reading_time_id INTEGER,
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

  CREATE TABLE IF NOT EXISTS settings (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    theme TEXT NOT NULL DEFAULT 'light' CHECK (theme IN ('light', 'dark')),
    quran_font_size INTEGER NOT NULL DEFAULT 28 CHECK (quran_font_size BETWEEN 18 AND 64),
    mushaf_zoom INTEGER NOT NULL DEFAULT 100 CHECK (mushaf_zoom BETWEEN 80 AND 160),
    reader_page_mode TEXT NOT NULL DEFAULT 'auto' CHECK (reader_page_mode IN ('auto', 'single', 'spread')),
    reader_fit_mode TEXT NOT NULL DEFAULT 'height' CHECK (reader_fit_mode IN ('height', 'width', 'custom')),
    show_ayah_numbers INTEGER NOT NULL DEFAULT 1 CHECK (show_ayah_numbers IN (0, 1)),
    last_opened_page INTEGER NOT NULL DEFAULT 1 CHECK (last_opened_page BETWEEN 1 AND 604),
    startup_enabled INTEGER NOT NULL DEFAULT 0 CHECK (startup_enabled IN (0, 1)),
    notifications_enabled INTEGER NOT NULL DEFAULT 1 CHECK (notifications_enabled IN (0, 1)),
    pre_session_widget_enabled INTEGER NOT NULL DEFAULT 1 CHECK (pre_session_widget_enabled IN (0, 1)),
    spiritual_audio_enabled INTEGER NOT NULL DEFAULT 1 CHECK (spiritual_audio_enabled IN (0, 1)),
    spiritual_messages_enabled INTEGER NOT NULL DEFAULT 1 CHECK (spiritual_messages_enabled IN (0, 1)),
    smart_suggestions_enabled INTEGER NOT NULL DEFAULT 1 CHECK (smart_suggestions_enabled IN (0, 1)),
    selected_tafsir_id TEXT NOT NULL DEFAULT 'saadi' CHECK (selected_tafsir_id IN ('saadi', 'muyassar', 'ibn-kathir', 'tabari', 'qurtubi')),
    spiritual_content_mode TEXT NOT NULL DEFAULT 'all' CHECK (spiritual_content_mode IN ('all', 'verse_dua', 'hadith', 'encouragement')),
    close_behavior TEXT NOT NULL DEFAULT 'tray' CHECK (close_behavior IN ('tray', 'quit'))
  );

  CREATE TABLE IF NOT EXISTS spiritual_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL CHECK (type IN ('verse', 'hadith', 'dua', 'dhikr', 'encouragement')),
    text TEXT,
    source TEXT,
    reference TEXT,
    occasion TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1 CHECK (enabled IN (0, 1)),
    surah_number INTEGER,
    ayah_start INTEGER,
    ayah_end INTEGER,
    narrator TEXT,
    grade TEXT,
    review_url TEXT
  );

  CREATE TABLE IF NOT EXISTS spiritual_message_state (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    last_message_id INTEGER,
    last_missed_session_id INTEGER,
    FOREIGN KEY (last_message_id) REFERENCES spiritual_messages(id) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS reader_state (
    session_id INTEGER PRIMARY KEY,
    page INTEGER NOT NULL CHECK (page BETWEEN 1 AND 604),
    selected_global_ayah INTEGER,
    scroll_position REAL NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES reading_sessions(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS smart_suggestions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plan_id INTEGER NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('change_session_time', 'decrease_duration', 'increase_duration', 'reduce_daily_sessions')),
    status TEXT NOT NULL CHECK (status IN ('pending', 'applied', 'dismissed', 'snoozed', 'expired')),
    rule_version INTEGER NOT NULL,
    window_start_utc TEXT NOT NULL,
    window_end_utc TEXT NOT NULL,
    evidence_json TEXT NOT NULL,
    suggested_change_json TEXT NOT NULL,
    generated_at_utc TEXT NOT NULL,
    applied_at_utc TEXT,
    dismissed_at_utc TEXT,
    snoozed_until_utc TEXT,
    expires_at_utc TEXT NOT NULL,
    FOREIGN KEY (plan_id) REFERENCES reading_plan(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_smart_suggestions_plan_status
  ON smart_suggestions(plan_id, status, generated_at_utc);

  CREATE INDEX IF NOT EXISTS idx_sessions_plan_date
  ON reading_sessions(plan_id, scheduled_date, scheduled_time);

`

export const USER_DATABASE_SEED = `
  INSERT OR IGNORE INTO settings (
    id, theme, quran_font_size, mushaf_zoom, reader_page_mode, reader_fit_mode, show_ayah_numbers, last_opened_page
  ) VALUES (1, 'light', 28, 100, 'auto', 'height', 1, 1);

  INSERT OR IGNORE INTO spiritual_message_state (id, last_message_id, last_missed_session_id)
  VALUES (1, NULL, NULL);
`
