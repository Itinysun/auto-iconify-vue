import { IconStatus } from '../types'
import type { IconCacheEntry, IconCacheStats, AutoIconifyConfig, IconDownloadResult } from '../types'
import { generateIconPath } from './iconPath'

type InternalConfig = Required<Omit<AutoIconifyConfig, 'isDevelopment'>> & {
  isDevelopment: () => boolean
}

export class IconCacheManager {
  private cache = new Map<string, IconCacheEntry>()
  private readonly config: InternalConfig
  private readonly storageAvailable = typeof localStorage !== 'undefined'

  constructor(config: AutoIconifyConfig = {}) {
    this.config = {
      isDevelopment: config.isDevelopment ?? (() => true),
      cacheExpireTime: config.cacheExpireTime ?? 24 * 60 * 60 * 1000,
      storageKey: config.storageKey ?? 'auto-iconify-cache-v1',
      downloadApiEndpoint: config.downloadApiEndpoint ?? '/api/download-icon',
      iconPathPrefix: config.iconPathPrefix ?? '/icons',
    }
    this.loadFromStorage()
  }

  private loadFromStorage(): void {
    if (!this.storageAvailable) return
    try {
      const stored = localStorage.getItem(this.config.storageKey)
      if (!stored) return
      const data = JSON.parse(stored) as Record<string, IconCacheEntry>
      for (const [key, entry] of Object.entries(data)) {
        if (Date.now() - entry.lastChecked > this.config.cacheExpireTime) continue
        this.cache.set(key, { ...entry, downloadPromise: undefined })
      }
    } catch {
      console.warn('[auto-iconify] Failed to load icon cache from localStorage')
    }
  }

  private saveToStorage(): void {
    if (!this.storageAvailable) return
    try {
      const data: Record<string, IconCacheEntry> = {}
      for (const [key, entry] of this.cache) {
        const { downloadPromise: _p, ...rest } = entry
        data[key] = rest
      }
      localStorage.setItem(this.config.storageKey, JSON.stringify(data))
    } catch {
      console.warn('[auto-iconify] Failed to save icon cache to localStorage')
    }
  }

  get(iconName: string): IconCacheEntry | undefined {
    const entry = this.cache.get(iconName)
    if (entry && Date.now() - entry.lastChecked > this.config.cacheExpireTime) {
      entry.status = IconStatus.UNKNOWN
      entry.lastChecked = Date.now()
      entry.error = undefined
    }
    return entry
  }

  set(iconName: string, partial: Partial<IconCacheEntry>): IconCacheEntry {
    const existing = this.cache.get(iconName)
    const entry: IconCacheEntry = {
      name: iconName,
      status: IconStatus.UNKNOWN,
      lastChecked: Date.now(),
      ...existing,
      ...partial,
    }
    this.cache.set(iconName, entry)
    this.saveToStorage()
    return entry
  }

  updateStatus(
    iconName: string,
    status: IconStatus,
    extra?: Partial<IconCacheEntry>
  ): IconCacheEntry {
    return this.set(iconName, { status, lastChecked: Date.now(), ...extra })
  }

  markAsExists(iconName: string, svgContent?: string): IconCacheEntry {
    return this.updateStatus(iconName, IconStatus.EXISTS, { svgContent })
  }

  markAsDownloading(
    iconName: string,
    downloadPromise: Promise<IconDownloadResult>
  ): IconCacheEntry {
    return this.updateStatus(iconName, IconStatus.DOWNLOADING, { downloadPromise })
  }

  markAsDownloaded(iconName: string, svgContent?: string): IconCacheEntry {
    const entry = this.updateStatus(iconName, IconStatus.DOWNLOADED, { svgContent })
    delete entry.downloadPromise
    return entry
  }

  markAsFailed(iconName: string, error: string): IconCacheEntry {
    const entry = this.updateStatus(iconName, IconStatus.FAILED, { error })
    delete entry.downloadPromise
    return entry
  }

  isKnownToExist(iconName: string): boolean {
    const s = this.get(iconName)?.status
    return s === IconStatus.EXISTS || s === IconStatus.DOWNLOADED
  }

  isDownloading(iconName: string): boolean {
    return this.get(iconName)?.status === IconStatus.DOWNLOADING
  }

  hasFailed(iconName: string): boolean {
    return this.get(iconName)?.status === IconStatus.FAILED
  }

  getSvgContent(iconName: string): string | undefined {
    return this.get(iconName)?.svgContent
  }

  getDownloadPromise(iconName: string): Promise<IconDownloadResult> | undefined {
    return this.get(iconName)?.downloadPromise
  }

  canRetryFailedDownload(iconName: string, retryDelayMs = 30000): boolean {
    const entry = this.get(iconName)
    if (!entry || entry.status !== IconStatus.FAILED) return true
    return Date.now() - entry.lastChecked >= retryDelayMs
  }

  resetFailedIcon(iconName: string): void {
    const entry = this.get(iconName)
    if (entry?.status === IconStatus.FAILED) {
      entry.status = IconStatus.UNKNOWN
      entry.error = undefined
      entry.lastChecked = Date.now()
      this.saveToStorage()
    }
  }

  clear(iconName?: string): void {
    if (iconName) {
      this.cache.delete(iconName)
    } else {
      this.cache.clear()
    }
    this.saveToStorage()
  }

  getStats(): IconCacheStats {
    const stats: IconCacheStats = { total: this.cache.size, exists: 0, downloading: 0, downloaded: 0, failed: 0, unknown: 0 }
    for (const entry of this.cache.values()) {
      switch (entry.status) {
        case IconStatus.EXISTS: stats.exists++; break
        case IconStatus.DOWNLOADING: stats.downloading++; break
        case IconStatus.DOWNLOADED: stats.downloaded++; break
        case IconStatus.FAILED: stats.failed++; break
        default: stats.unknown++
      }
    }
    return stats
  }

  async validateExistingIcons(): Promise<void> {
    if (!this.config.isDevelopment()) return
    for (const [iconName, entry] of this.cache) {
      if (entry.status !== IconStatus.EXISTS && entry.status !== IconStatus.DOWNLOADED) continue
      const { fullPath } = generateIconPath(iconName, {
        iconPathPrefix: this.config.iconPathPrefix,
        organizeByLibrary: true,
      })
      try {
        const res = await fetch(fullPath)
        if (!res.ok) this.updateStatus(iconName, IconStatus.UNKNOWN)
      } catch {
        this.updateStatus(iconName, IconStatus.UNKNOWN)
      }
    }
  }
}

export const iconCache = new IconCacheManager()
