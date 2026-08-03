export type ReaderPageMode = 'auto' | 'single' | 'spread'
export type ReaderFitMode = 'height' | 'width' | 'custom'

export type ReaderLayoutInput = {
  workspaceWidth: number
  workspaceHeight: number
  pageMode: ReaderPageMode
  fitMode: ReaderFitMode
  zoom: number
}

export type ReaderLayoutResult = {
  pageCount: 1 | 2
  width: number
  height: number
  pageWidth: number
}

const PAGE_RATIO = 2 / 3
const SPREAD_GAP = 20
const MIN_COMFORTABLE_PAGE_WIDTH = 390
const MIN_WORKSPACE_HEIGHT = 320

export function clampReaderZoom(value: number): number {
  return Math.max(80, Math.min(160, Math.round(value / 10) * 10))
}

function dimensionsFor(pageCount: 1 | 2, height: number) {
  const pageWidth = height * PAGE_RATIO
  return {
    width: pageWidth * pageCount + (pageCount === 2 ? SPREAD_GAP : 0),
    height,
    pageWidth,
  }
}

export function resolveReaderLayout(input: ReaderLayoutInput): ReaderLayoutResult {
  const workspaceWidth = Math.max(240, Number.isFinite(input.workspaceWidth) ? input.workspaceWidth : 240)
  const workspaceHeight = Math.max(MIN_WORKSPACE_HEIGHT, Number.isFinite(input.workspaceHeight) ? input.workspaceHeight : MIN_WORKSPACE_HEIGHT)
  const spreadAtFullHeight = dimensionsFor(2, workspaceHeight)
  const spreadPageWidthAtFit = Math.min(
    spreadAtFullHeight.pageWidth,
    Math.max(0, (workspaceWidth - SPREAD_GAP) / 2),
  )
  const spreadIsComfortable = spreadPageWidthAtFit >= MIN_COMFORTABLE_PAGE_WIDTH

  const pageCount: 1 | 2 = input.pageMode === 'single'
    ? 1
    : input.pageMode === 'spread'
      ? (workspaceWidth >= 680 ? 2 : 1)
      : (spreadIsComfortable ? 2 : 1)

  const heightFit = Math.min(
    workspaceHeight,
    pageCount === 2
      ? ((workspaceWidth - SPREAD_GAP) / 2) / PAGE_RATIO
      : workspaceWidth / PAGE_RATIO,
  )
  const widthFit = pageCount === 2
    ? ((workspaceWidth - SPREAD_GAP) / 2) / PAGE_RATIO
    : workspaceWidth / PAGE_RATIO
  const customHeight = Math.min(heightFit * (clampReaderZoom(input.zoom) / 100), widthFit)
  const height = input.fitMode === 'width'
    ? widthFit
    : input.fitMode === 'custom'
      ? customHeight
      : heightFit
  const dimensions = dimensionsFor(pageCount, Math.max(1, height))

  return {
    pageCount,
    width: Math.min(workspaceWidth, dimensions.width),
    height: dimensions.height,
    pageWidth: dimensions.pageWidth,
  }
}

export type ReaderSidebarMode = 'full' | 'rail' | 'drawer'

export function resolveReaderSidebarMode(windowWidth: number): ReaderSidebarMode {
  if (windowWidth >= 1600) return 'full'
  if (windowWidth >= 1280) return 'rail'
  return 'drawer'
}
