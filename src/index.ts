import type { App } from 'vue'
import AutoIconifyIcon from './components/AutoIconifyIcon.vue'
import LoadingIcon from './components/LoadingIcon.vue'
import ErrorIcon from './components/ErrorIcon.vue'
import DefaultIcon from './components/DefaultIcon.vue'
import { debugEnvironmentDetection, createEnvironmentDetector } from './utils/env'
import type { AutoIconifyInstallOptions } from './types'

export { AutoIconifyIcon, LoadingIcon, ErrorIcon, DefaultIcon }

export { iconCache, IconCacheManager } from './utils/iconCache'
export { iconDownloader, IconDownloader } from './utils/iconDownloader'
export { generateIconPath, parseIconName, legacyIconNameToFileName } from './utils/iconPath'
export {
  defaultIsDevelopment,
  createEnvironmentDetector,
  createPriorityEnvironmentDetector,
  debugEnvironmentDetection,
  getEnvironmentMode,
} from './utils/env'

export type {
  AutoIconifyProps,
  IconDownloadResult,
  IconCacheEntry,
  IconCacheStats,
  AutoIconifyConfig,
  IconDownloaderOptions,
  AutoIconifyInstallOptions,
} from './types'
export type { IconPathConfig, IconPathInfo } from './utils/iconPath'
export { IconStatus } from './types'

export const install = (app: App, options?: AutoIconifyInstallOptions) => {
  const envDetector = createEnvironmentDetector(options?.isDevelopment)

  if (envDetector()) {
    console.log(
      '%c🚀 AutoIconify 开发模式已启用',
      'color: #42b883; font-weight: bold; background: #f0f9ff; padding: 2px 8px; border-radius: 4px;',
      '\n• 图标自动下载已启用'
        + (options?.isDevelopment ? '\n• 使用了用户自定义环境检测函数' : '')
        + '\n• 使用 window.AutoIconify?.debugEnv() 查看详细信息'
    )

    if (typeof window !== 'undefined') {
      type DebugWindow = Window & { AutoIconify?: { debugEnv: () => void } }
      ;(window as DebugWindow).AutoIconify = {
        debugEnv: () => debugEnvironmentDetection(options?.isDevelopment),
      }
    }
  }

  app.component('AutoIconifyIcon', AutoIconifyIcon)
  app.component('LoadingIcon', LoadingIcon)
  app.component('ErrorIcon', ErrorIcon)
  app.component('DefaultIcon', DefaultIcon)

  if (options) {
    app.config.globalProperties.$autoIconify = options
    app.provide('auto-iconify-options', options)
  }
}

const AutoIconifyVue = {
  install,
  AutoIconifyIcon,
  LoadingIcon,
  ErrorIcon,
  DefaultIcon,
}

export default AutoIconifyVue
