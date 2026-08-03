export const WIRD_APPLICATION_ID = 0x57495244 // ASCII: WIRD
export const WIRD_SCHEMA_VERSION = 4

export const WIRD_REQUIRED_TABLES = [
  'reading_plan',
  'reading_times',
  'reading_progress',
  'reading_sessions',
  'settings',
  'reader_state',
] as const
