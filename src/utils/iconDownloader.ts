import type { IconDownloadResult, AutoIconifyConfig } from '../types'
import { IconCacheManager, iconCache } from './iconCache'

type DownloaderConfig = Required<Pick<AutoIconifyConfig,
  'isDevelopment' | 'cacheExpireTime' | 'storageKey' | 'downloadApiEndpoint' | 'iconPathPrefix'
>>

export class IconDownloader {
  private readonly config: DownloaderConfig
  private readonly cacheManager: IconCacheManager

  constructor(cacheManager: IconCacheManager, config: AutoIconifyConfig = {}) {
    this.cacheManager = cacheManager
    this.config = {
      isDevelopment: config.isDevelopment ?? (() => true),
      cacheExpireTime: config.cacheExpireTime ?? 24 * 60 * 60 * 1000,
      storageKey: config.storageKey ?? 'auto-iconify-cache-v1',
      downloadApiEndpoint: config.downloadApiEndpoint ?? '/api/download-icon',
      iconPathPrefix: config.iconPathPrefix ?? '/icons',
    }
  }

  async downloadIcon(iconName: string, forceDownload = false): Promise<IconDownloadResult> {
    if (!iconName) {
      const error = 'Icon name is required'
      this.cacheManager.markAsFailed(iconName, error)
      return { success: false, message: error, exists: false, error }
    }

    if (!forceDownload) {
      if (this.cacheManager.isKnownToExist(iconName)) {
        return {
          success: true,
          message: 'Icon exists in cache',
          exists: true,
          downloaded: false,
          svgContent: this.cacheManager.getSvgContent(iconName),
        }
      }

      if (this.cacheManager.isDownloading(iconName)) {
        const promise = this.cacheManager.getDownloadPromise(iconName)
        if (promise) {
          try { return await promise } catch { /* fall through to new download */ }
        }
      }

      if (this.cacheManager.hasFailed(iconName)) {
        const entry = this.cacheManager.get(iconName)
        if (Date.now() - (entry?.lastChecked ?? 0) < 30000) {
          return {
            success: false,
            message: 'Icon download failed recently',
            exists: false,
            error: entry?.error ?? 'Download failed',
          }
        }
      }
    }

    const promise = this.performDownload(iconName)
    this.cacheManager.markAsDownloading(iconName, promise)
    return promise
  }

  private async performDownload(iconName: string): Promise<IconDownloadResult> {
    try {
      const url = `${this.config.downloadApiEndpoint}?name=${encodeURIComponent(iconName)}`
      const response = await fetch(url)
      const result = await response.json() as IconDownloadResult

      if (!response.ok) throw new Error(result.error ?? `HTTP ${response.status}`)

      if (result.success) {
        if (result.exists && !result.downloaded) {
          this.cacheManager.markAsExists(iconName, result.svgContent)
        } else if (result.downloaded) {
          this.cacheManager.markAsDownloaded(iconName, result.svgContent)
        }
      } else {
        this.cacheManager.markAsFailed(iconName, result.error ?? 'Download failed')
      }

      return result
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unknown error'
      console.error('[auto-iconify] Failed to download icon:', error)
      this.cacheManager.markAsFailed(iconName, msg)
      return {
        success: false,
        message: 'Failed to download icon',
        exists: false,
        error: msg,
        details: error instanceof Error ? error.stack : undefined,
      }
    }
  }

  async downloadIcons(iconNames: string[]): Promise<Record<string, IconDownloadResult>> {
    const results: Record<string, IconDownloadResult> = {}
    const LIMIT = 5
    for (let i = 0; i < iconNames.length; i += LIMIT) {
      const chunk = iconNames.slice(i, i + LIMIT)
      await Promise.all(
        chunk.map(async name => {
          results[name] = await this.downloadIcon(name)
        })
      )
    }
    return results
  }

  async checkIconExists(iconName: string): Promise<boolean> {
    try {
      return (await this.downloadIcon(iconName)).exists
    } catch {
      return false
    }
  }
}

export const iconDownloader = new IconDownloader(iconCache)
