const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const asar = require('@electron/asar');

const unpackedDir = path.resolve(process.argv[2] || 'release/win-unpacked');
const resourcesDir = path.join(unpackedDir, 'resources');
const quranDatabasePath = path.join(resourcesDir, 'quran.db');
const databasePath = path.join(resourcesDir, 'mushaf-layout.db');
const asarPath = path.join(resourcesDir, 'app.asar');

for (const requiredPath of [quranDatabasePath, databasePath, asarPath]) {
  if (!fs.existsSync(requiredPath)) {
    throw new Error(`Missing packaged resource: ${requiredPath}`);
  }
}

const quranDatabase = new DatabaseSync(quranDatabasePath, { readOnly: true });
const surahCount = quranDatabase.prepare('SELECT COUNT(*) AS count FROM surahs').get().count;
const ayahCount = quranDatabase.prepare('SELECT COUNT(*) AS count FROM ayahs').get().count;
quranDatabase.close();

if (surahCount !== 114 || ayahCount !== 6236) {
  throw new Error(`Packaged Quran database is invalid: ${surahCount} surahs, ${ayahCount} ayahs`);
}

const database = new DatabaseSync(databasePath, { readOnly: true });
const journalMode = database.prepare('PRAGMA journal_mode').get().journal_mode;
const pageCount = database.prepare('SELECT COUNT(*) AS count FROM mushaf_pages').get().count;
const glyphCount = database.prepare('SELECT COUNT(*) AS count FROM mushaf_words').get().count;
database.close();

if (journalMode !== 'delete') {
  throw new Error(`Packaged Mushaf database uses ${journalMode} journal mode; Program Files requires delete`);
}

for (const sidecarPath of [`${databasePath}-wal`, `${databasePath}-shm`]) {
  if (fs.existsSync(sidecarPath)) throw new Error(`Packaged database sidecar must not exist: ${sidecarPath}`);
}

if (pageCount !== 604) {
  throw new Error(`Packaged layout has ${pageCount} pages instead of 604`);
}

const packagedFiles = asar.listPackage(asarPath);
const fontPattern = /^\\dist\\qpc-v2\\p(\d+)\.woff$/;
const packagedFonts = packagedFiles.filter((entry) => {
  const match = entry.match(fontPattern);
  if (!match) return false;
  const pageNumber = Number(match[1]);
  return pageNumber >= 1 && pageNumber <= 604;
});

if (packagedFonts.length !== 604) {
  throw new Error(`Packaged app has ${packagedFonts.length} QPC V2 fonts instead of 604`);
}

const requiredAudioFiles = [
  'app-open.mp3',
  'close-app.mp3',
  'notification.mp3',
  'pre-session.mp3',
  'session-completed.mp3',
  'session-start.mp3',
].map((fileName) => `\\dist\\sounds\\${fileName}`);

for (const audioFile of requiredAudioFiles) {
  if (!packagedFiles.includes(audioFile)) {
    throw new Error(`Missing packaged spiritual audio: ${audioFile}`);
  }
}

if (!packagedFiles.includes('\\dist\\sounds\\NOTICE.md')) {
  throw new Error('Missing packaged Quran recitation notice');
}

console.log(
  `Production package verified: ${surahCount} surahs, ${ayahCount} ayahs, ${pageCount} Mushaf pages, ` +
  `${glyphCount} glyph records, ${packagedFonts.length} fonts, ${requiredAudioFiles.length} audio files.`,
);
