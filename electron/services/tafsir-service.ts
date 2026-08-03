import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sanitizeHtml from 'sanitize-html'
import type { QuranDatabase } from '../database/quran-database'

export type TafsirId = 'saadi' | 'muyassar' | 'ibn-kathir' | 'tabari' | 'qurtubi'
export type TafsirAvailability = 'available' | 'missing'

export type TafsirDefinition = {
  id: TafsirId
  displayName: string
  shortName: string
  description: string
  fileName: string
  order: number
  isDefault: boolean
  language: 'ar'
  sourceName: 'QUL by Tarteel'
  sourceUrl: string
  author: string
}

export type PublicTafsirDefinition = Omit<TafsirDefinition, 'fileName'> & {
  availability: TafsirAvailability
}

export type TafsirResult = {
  tafsirId: TafsirId
  tafsirName: string
  requestedAyahKey: string
  sourceAyahKey: string
  coveredAyahKeys: string[]
  isGrouped: boolean
  textHtml: string
  textPlain: string
  sourceName: 'QUL by Tarteel'
}

const QUL_TAFSIR_SOURCE_URL = 'https://qul.tarteel.ai/resources'

export const TAFSIR_REGISTRY: readonly TafsirDefinition[] = [
  { id: 'saadi', displayName: 'تفسير السعدي — تيسير الكريم الرحمن', shortName: 'تفسير السعدي', description: 'واضح وسهل، ويركز على المعاني والهدايات.', fileName: 'ar-tafseer-al-saddi.db', order: 1, isDefault: true, language: 'ar', sourceName: 'QUL by Tarteel', sourceUrl: QUL_TAFSIR_SOURCE_URL, author: 'عبد الرحمن بن ناصر السعدي' },
  { id: 'muyassar', displayName: 'التفسير الميسر', shortName: 'التفسير الميسر', description: 'شرح مختصر ومباشر لمعنى الآية.', fileName: 'ar-tafsir-muyassar.db', order: 2, isDefault: false, language: 'ar', sourceName: 'QUL by Tarteel', sourceUrl: QUL_TAFSIR_SOURCE_URL, author: 'نخبة من العلماء' },
  { id: 'ibn-kathir', displayName: 'تفسير ابن كثير — تفسير القرآن العظيم', shortName: 'تفسير ابن كثير', description: 'تفسير موسع يعتمد على القرآن والسنة وأقوال السلف.', fileName: 'ar-tafsir-ibn-kathir.db', order: 3, isDefault: false, language: 'ar', sourceName: 'QUL by Tarteel', sourceUrl: QUL_TAFSIR_SOURCE_URL, author: 'إسماعيل بن عمر ابن كثير' },
  { id: 'tabari', displayName: 'تفسير الطبري — جامع البيان', shortName: 'تفسير الطبري', description: 'تفسير موسوعي يعرض أقوال المفسرين ويرجح بينها.', fileName: 'ar-tafsir-al-tabari.db', order: 4, isDefault: false, language: 'ar', sourceName: 'QUL by Tarteel', sourceUrl: QUL_TAFSIR_SOURCE_URL, author: 'محمد بن جرير الطبري' },
  { id: 'qurtubi', displayName: 'تفسير القرطبي — الجامع لأحكام القرآن', shortName: 'تفسير القرطبي', description: 'يهتم بالأحكام الفقهية واللغة والقراءات.', fileName: 'ar-tafseer-al-qurtubi.db', order: 5, isDefault: false, language: 'ar', sourceName: 'QUL by Tarteel', sourceUrl: QUL_TAFSIR_SOURCE_URL, author: 'محمد بن أحمد القرطبي' },
] as const

export function resolveTafsirDirectory(input: {
  isPackaged: boolean
  resourcesPath: string
  appPath: string
}): string {
  return input.isPackaged
    ? path.join(input.resourcesPath, 'tafsir')
    : path.join(input.appPath, 'resources', 'tafsir')
}

export function sanitizeTafsirHtml(rawHtml: string): { textHtml: string; textPlain: string } {
  const textHtml = sanitizeHtml(rawHtml, {
    allowedTags: ['p', 'br', 'strong', 'b', 'em', 'i', 'ul', 'ol', 'li', 'blockquote', 'span', 'h3', 'h4'],
    allowedAttributes: { span: ['class'] },
    allowedClasses: { span: ['qpc-hafs'] },
    allowedSchemes: [],
    allowProtocolRelative: false,
    disallowedTagsMode: 'discard',
    enforceHtmlBoundary: true,
  }).trim()
  const textPlain = sanitizeHtml(textHtml, { allowedTags: [], allowedAttributes: {} })
    .replace(/\s+/g, ' ')
    .trim()
  return { textHtml, textPlain }
}

function parseAyahKey(value: unknown): { key: string; surah: number; ayah: number } {
  if (typeof value !== 'string' || !/^(?:[1-9]|[1-9]\d|1[01]\d):[1-9]\d{0,2}$/.test(value)) {
    throw new Error('Invalid ayah key')
  }
  const [surah, ayah] = value.split(':').map(Number)
  if (surah < 1 || surah > 114) throw new Error('Invalid ayah key')
  return { key: `${surah}:${ayah}`, surah, ayah }
}

function registryEntry(value: unknown): TafsirDefinition {
  if (typeof value !== 'string') throw new Error('Invalid tafsir id')
  const entry = TAFSIR_REGISTRY.find((item) => item.id === value)
  if (!entry) throw new Error('Invalid tafsir id')
  return entry
}

type TafsirRow = {
  ayah_key: string
  group_ayah_key: string
  from_ayah: string
  to_ayah: string
  ayah_keys: string
  text: string
}

export class TafsirService {
  private readonly connections = new Map<TafsirId, DatabaseSync>()
  private readonly cache = new Map<string, TafsirResult | null>()

  constructor(
    private readonly directoryPath: string,
    private readonly quranDatabase: QuranDatabase,
    private readonly getSelectedSetting: () => string,
    private readonly saveSelectedSetting: (tafsirId: TafsirId) => void,
  ) {}

  private filePath(definition: TafsirDefinition): string {
    return path.join(this.directoryPath, definition.fileName)
  }

  private available(definition: TafsirDefinition): boolean {
    try {
      return fs.statSync(this.filePath(definition)).isFile()
    } catch {
      return false
    }
  }

  list(): PublicTafsirDefinition[] {
    return [...TAFSIR_REGISTRY]
      .sort((a, b) => a.order - b.order)
      .map(({ fileName: _fileName, ...definition }) => ({
        ...definition,
        availability: this.available(registryEntry(definition.id)) ? 'available' : 'missing',
      }))
  }

  getSelected(): TafsirId | null {
    const available = TAFSIR_REGISTRY.filter((definition) => this.available(definition))
    if (available.length === 0) return null
    const stored = TAFSIR_REGISTRY.find((definition) => definition.id === this.getSelectedSetting())
    if (stored && this.available(stored)) return stored.id
    const defaultDefinition = TAFSIR_REGISTRY.find((definition) => definition.isDefault)
    return defaultDefinition && this.available(defaultDefinition)
      ? defaultDefinition.id
      : available.sort((a, b) => a.order - b.order)[0].id
  }

  setSelected(value: unknown): TafsirId {
    const definition = registryEntry(value)
    if (!this.available(definition)) throw new Error('هذا التفسير غير متوفر في ملفات التطبيق.')
    this.saveSelectedSetting(definition.id)
    return definition.id
  }

  private connection(definition: TafsirDefinition): DatabaseSync {
    const existing = this.connections.get(definition.id)
    if (existing) return existing
    if (!this.available(definition)) throw new Error('هذا التفسير غير متوفر في ملفات التطبيق.')
    let database: DatabaseSync | null = null
    try {
      database = new DatabaseSync(this.filePath(definition), { readOnly: true })
      const columns = database.prepare('PRAGMA table_info(tafsir)').all() as Array<{ name: string }>
      const names = columns.map((column) => column.name)
      const expected = ['ayah_key', 'group_ayah_key', 'from_ayah', 'to_ayah', 'ayah_keys', 'text']
      if (expected.some((name) => !names.includes(name))) {
        database.close()
        throw new Error('Invalid tafsir schema')
      }
      this.connections.set(definition.id, database)
      return database
    } catch {
      database?.close()
      throw new Error('تعذر فتح قاعدة بيانات التفسير. جرّب تفسيرًا آخر أو أعد تثبيت التطبيق.')
    }
  }

  private cacheSet(key: string, value: TafsirResult | null): void {
    if (this.cache.has(key)) this.cache.delete(key)
    this.cache.set(key, value)
    while (this.cache.size > 80) this.cache.delete(this.cache.keys().next().value as string)
  }

  get(input: unknown): TafsirResult | null {
    if (!input || typeof input !== 'object') throw new Error('Invalid tafsir request')
    const value = input as Record<string, unknown>
    const definition = registryEntry(value.tafsirId)
    const requested = parseAyahKey(value.ayahKey)
    if (!this.quranDatabase.getAyah(requested.surah, requested.ayah)) throw new Error('Invalid ayah key')
    const cacheKey = `${definition.id}:${requested.key}`
    if (this.cache.has(cacheKey)) return this.cache.get(cacheKey) ?? null
    const database = this.connection(definition)
    const requestedRow = database.prepare('SELECT ayah_key,group_ayah_key,from_ayah,to_ayah,ayah_keys,text FROM tafsir WHERE ayah_key=? LIMIT 1').get(requested.key) as TafsirRow | undefined
    if (!requestedRow) {
      this.cacheSet(cacheKey, null)
      return null
    }
    const groupKey = requestedRow.group_ayah_key || requestedRow.ayah_key
    const sourceRow = requestedRow.text?.trim()
      ? requestedRow
      : database.prepare('SELECT ayah_key,group_ayah_key,from_ayah,to_ayah,ayah_keys,text FROM tafsir WHERE ayah_key=? LIMIT 1').get(groupKey) as TafsirRow | undefined
    if (!sourceRow?.text?.trim()) {
      this.cacheSet(cacheKey, null)
      return null
    }
    const coveredAyahKeys = sourceRow.ayah_keys
      .split(',')
      .map((key) => key.trim())
      .filter((key) => /^\d{1,3}:\d{1,3}$/.test(key))
    const normalizedCovered = coveredAyahKeys.length ? coveredAyahKeys : [sourceRow.ayah_key]
    const sanitized = sanitizeTafsirHtml(sourceRow.text)
    if (!sanitized.textPlain) {
      this.cacheSet(cacheKey, null)
      return null
    }
    const result: TafsirResult = {
      tafsirId: definition.id,
      tafsirName: definition.shortName,
      requestedAyahKey: requested.key,
      sourceAyahKey: sourceRow.ayah_key,
      coveredAyahKeys: normalizedCovered,
      isGrouped: normalizedCovered.length > 1,
      ...sanitized,
      sourceName: definition.sourceName,
    }
    this.cacheSet(cacheKey, result)
    return result
  }

  close(): void {
    for (const database of this.connections.values()) database.close()
    this.connections.clear()
    this.cache.clear()
  }
}
