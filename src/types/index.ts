export interface AutoIconifyProps {
  name?: string
  icon?: string
  size?: string | number
  class?: string
  autoDownload?: boolean
  showLoadingState?: boolean
  showErrorState?: boolean
  config?: Partial<AutoIconifyConfig>
}

export interface IconDownloadResult {
  success: boolean
  message: string
  path?: string
  exists: boolean
  downloaded?: boolean
  error?: string
  details?: string
  svgContent?: string
}

export enum IconStatus {
  UNKNOWN = 'unknown',
  EXISTS = 'exists',
  DOWNLOADING = 'downloading',
  DOWNLOADED = 'downloaded',
  FAILED = 'failed',
}

export interface IconCacheEntry {
  name: string
  status: IconStatus
  svgContent?: string
  error?: string
  lastChecked: number
  downloadPromise?: Promise<IconDownloadResult>
}

export interface IconCacheStats {
  total: number
  exists: number
  downloading: number
  downloaded: number
  failed: number
  unknown: number
}

export interface AutoIconifyConfig {
  isDevelopment?: () => boolean
  cacheExpireTime?: number
  storageKey?: string
  downloadApiEndpoint?: string
  iconPathPrefix?: string
}

export interface IconDownloaderOptions {
  iconDir?: string
  iconSource?: 'iconify' | 'custom'
  customUrlTemplate?: string
  apiEndpoint?: string
  isDevelopment?: () => boolean
}

export type AutoIconifyInstallOptions = Partial<AutoIconifyConfig>
