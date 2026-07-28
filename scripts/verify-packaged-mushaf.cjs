const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const asar = require('@electron/asar');

const unpackedDir = path.resolve(process.argv[2] || 'release/win-unpacked');
const resourcesDir = path.join(unpackedDir, 'resources');
const databasePath = path.join(resourcesDir, 'mushaf-layout.db');
const asarPath = path.join(resourcesDir, 'app.asar');

for (const requiredPath of [databasePath, asarPath]) {
  if (!fs.existsSync(requiredPath)) {
    throw new Error(`Missing packaged resource: ${requiredPath}`);
  }
}

const database = new DatabaseSync(databasePath, { readOnly: true });
const pageCount = database.prepare('SELECT COUNT(*) AS count FROM mushaf_pages').get().count;
const glyphCount = database.prepare('SELECT COUNT(*) AS count FROM mushaf_words').get().count;
database.close();

if (pageCount !== 604) {
  throw new Error(`Packaged layout has ${pageCount} pages instead of 604`);
}

const packagedFiles = asar.listPackage(asarPath);
const fontPattern = /^\\dist\\quran-fonts\\v2\\p(\d+)\.woff2$/;
const packagedFonts = packagedFiles.filter((entry) => {
  const match = entry.match(fontPattern);
  if (!match) return false;
  const pageNumber = Number(match[1]);
  return pageNumber >= 1 && pageNumber <= 604;
});

if (packagedFonts.length !== 604) {
  throw new Error(`Packaged app has ${packagedFonts.length} QCF V2 fonts instead of 604`);
}

console.log(`Packaged Mushaf verified: ${pageCount} pages, ${glyphCount} glyph records, ${packagedFonts.length} fonts.`);
