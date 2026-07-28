export function MushafPageHeader({ names, juz }: { names: string[]; juz?: number }) {
  return (
    <header className="mushaf-page-header">
      <span>{names.map((name) => `سورة ${name}`).join(' · ')}</span>
      {juz && <span>الجزء {juz}</span>}
    </header>
  )
}
