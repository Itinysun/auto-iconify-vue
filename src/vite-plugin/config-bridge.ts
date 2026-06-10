import type { IconDownloaderOptions, AutoIconifyConfig } from '../types'
import { createEnvironmentDetector } from '../utils/env'

export function createConfigBridge(options: IconDownloaderOptions): Partial<AutoIconifyConfig> {
  const iconPathPrefix = options.iconDir?.startsWith('public/')
    ? `/${options.iconDir.replace('public/', '')}`
    : `/${options.iconDir ?? 'icons'}`

  return {
    iconPathPrefix,
    downloadApiEndpoint: options.apiEndpoint ?? '/api/download-icon',
    isDevelopment: createEnvironmentDetector(options.isDevelopment),
  }
}
