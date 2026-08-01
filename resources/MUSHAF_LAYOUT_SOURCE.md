# Mushaf layout source

- Word layout: Quran.com API v4 (`https://api.quran.com/api/v4`), Mushaf 1 / QPC V2 glyph data.
- Fonts: QPC V2 Font from Quranic Universal Library (QUL), developed by Tarteel.
- Font resource: https://qul.tarteel.ai/resources/font/249
- Original font developer: King Fahd Complex for the Printing of the Holy Quran.
- Calligraphy basis: Usman Taha.
- Font files: 604 local WOFF files in `public/qpc-v2`.
- Generated: 2026-07-28T22:36:07.247Z
- Pages: 604
- Words and verse-end glyphs: 83665
- Runtime network access: none

The glyph layout data is not covered by Wird's MIT license and remains subject
to the Quran Foundation developer terms:
https://api-docs.quran.foundation/legal/developer-terms/

The QPC V2 font files are separate third-party resources and are not covered by
Wird's MIT license. QUL provides the resource for download and application use,
but the resource page does not state an open-source software license for the
font files. See `../THIRD_PARTY_NOTICES.md` and `../LICENSE_SCOPE.md`.

The QPC V2 glyph data is used only for page rendering. `resources/quran.db` remains the
source of truth for ayah text, reading progress, searching, and session logic.
