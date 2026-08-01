const loadedFonts = new Map<number, Promise<string>>()

export function loadMushafPageFont(pageNumber: number): Promise<string> {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 604) {
    return Promise.reject(new Error(`رقم صفحة المصحف غير صالح: ${pageNumber}`))
  }
  const existing = loadedFonts.get(pageNumber)
  if (existing) return existing
  const fontName = `QPCV2-Page-${pageNumber}`
  const loading = new Promise<string>((resolve, reject) => {
    const face = new FontFace(
      fontName,
      `url('./qpc-v2/p${pageNumber}.woff') format('woff')`,
      { display: 'block' },
    )
    face
      .load()
      .then((loaded) => {
        document.fonts.add(loaded)
        resolve(fontName)
      })
      .catch(() => {
        loadedFonts.delete(pageNumber)
        reject(new Error(`تعذر تحميل خط صفحة المصحف ${pageNumber}`))
      })
  })
  loadedFonts.set(pageNumber, loading)
  return loading
}

export function preloadMushafPageFonts(pageNumber: number): void {
  for (const adjacentPage of [pageNumber - 1, pageNumber + 1]) {
    if (adjacentPage >= 1 && adjacentPage <= 604) {
      void loadMushafPageFont(adjacentPage).catch(() => undefined)
    }
  }
}
