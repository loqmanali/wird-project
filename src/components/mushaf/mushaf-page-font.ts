const loadedFonts = new Map<number, Promise<string>>()

export function loadMushafPageFont(pageNumber: number): Promise<string> {
  const existing = loadedFonts.get(pageNumber)
  if (existing) return existing
  const fontName = `QCF-Page-${pageNumber}`
  const loading = new Promise<string>((resolve, reject) => {
    const face = new FontFace(
      fontName,
      `url('./quran-fonts/v2/p${pageNumber}.woff2') format('woff2')`,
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
