import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { resolve, join, dirname } from 'node:path'
import type { IconDownloaderOptions } from '../types'
import { createConfigBridge } from './config-bridge'
import { createEnvironmentDetector, defaultIsDevelopment } from '../utils/env'
import { generateIconPath } from '../utils/iconPath'
import type { VitePluginCompat, Request, RequestResponse } from './types'

const defaultOptions: Required<IconDownloaderOptions> = {
  iconDir: 'public/icons',
  iconSource: 'iconify',
  customUrlTemplate: '',
  apiEndpoint: '/api/download-icon',
  isDevelopment: defaultIsDevelopment,
}

export function vitePluginAutoIconify(options: IconDownloaderOptions = {}): VitePluginCompat {
  const opts = { ...defaultOptions, ...options }
  const envDetector = createEnvironmentDetector(options.isDevelopment)

  return {
    name: 'vite-plugin-auto-iconify',

    config(config: Record<string, unknown>, { command }: { command: string }) {
      const shouldEnable =
        command === 'serve' || (options.isDevelopment !== undefined && envDetector())

      if (shouldEnable) {
        console.log('\x1b[36m%s\x1b[0m', '🔧 AutoIconify Vite 插件已启用 (开发模式)')
        console.log('  • 图标下载 API 端点:', opts.apiEndpoint)
        console.log('  • 图标保存目录:', opts.iconDir)

        const bridgeConfig = createConfigBridge(opts)
        const define = (config.define ?? {}) as Record<string, string>
        define.__AUTO_ICONIFY_CONFIG__ = JSON.stringify(bridgeConfig)
        config.define = define
      }
    },

    configureServer(server: {
      config: { command: string; root: string }
      middlewares: {
        use: (
          path: string,
          fn: (req: Request, res: RequestResponse) => Promise<void>
        ) => void
      }
    }) {
      const shouldEnable =
        server.config.command === 'serve' || (options.isDevelopment !== undefined && envDetector())

      if (!shouldEnable) return

      server.middlewares.use(opts.apiEndpoint, async (req, res) => {
        res.setHeader('Access-Control-Allow-Origin', '*')
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type')

        if (req.method === 'OPTIONS') {
          res.statusCode = 200
          res.end('')
          return
        }

        if (req.method !== 'GET' && req.method !== 'POST') {
          res.statusCode = 405
          res.end('Method Not Allowed')
          return
        }

        if (req.method === 'GET') {
          const url = new URL(req.url ?? '', `http://${req.headers.host}`)
          const iconName = url.searchParams.get('name') ?? ''
          await processIconRequest(iconName, opts, res, server.config.root)
        } else {
          let body = ''
          req.on('data', (chunk: unknown) => {
            body += String(chunk)
          })
          req.on('end', async () => {
            try {
              const data = JSON.parse(body) as { name?: string }
              await processIconRequest(data.name ?? '', opts, res, server.config.root)
            } catch {
              res.statusCode = 400
              res.end(JSON.stringify({ error: 'Invalid JSON' }))
            }
          })
        }
      })
    },
  }
}

async function processIconRequest(
  iconName: string,
  opts: Required<IconDownloaderOptions>,
  res: RequestResponse,
  root: string
): Promise<void> {
  if (!iconName) {
    res.statusCode = 400
    res.end(JSON.stringify({ error: 'Icon name is required' }))
    return
  }

  const iconDir = resolve(root, opts.iconDir)
  const pathInfo = generateIconPath(iconName, { iconPathPrefix: '', organizeByLibrary: true })
  const iconPath = join(iconDir, pathInfo.fullPath.replace(/^\//, ''))

  if (existsSync(iconPath)) {
    const svgContent = readFileSync(iconPath, 'utf8')
    res.statusCode = 200
    res.end(
      JSON.stringify({
        success: true,
        message: 'Icon already exists',
        path: iconPath,
        exists: true,
        svgContent,
      })
    )
    return
  }

  const iconDirPath = dirname(iconPath)
  if (!existsSync(iconDirPath)) mkdirSync(iconDirPath, { recursive: true })

  try {
    const svgContent = await downloadIcon(iconName, opts)
    if (!svgContent) {
      res.statusCode = 404
      res.end(JSON.stringify({ success: false, error: 'Icon not found', exists: false }))
      return
    }
    writeFileSync(iconPath, svgContent)
    res.statusCode = 200
    res.end(
      JSON.stringify({
        success: true,
        message: 'Icon downloaded',
        path: iconPath,
        exists: false,
        downloaded: true,
        svgContent,
      })
    )
  } catch (error) {
    res.statusCode = 500
    res.end(
      JSON.stringify({
        success: false,
        error: 'Failed to download icon',
        details: error instanceof Error ? error.message : 'Unknown error',
        exists: false,
      })
    )
  }
}

async function downloadIcon(
  iconName: string,
  opts: Required<IconDownloaderOptions>
): Promise<string | null> {
  if (opts.iconSource === 'iconify') return downloadFromIconify(iconName)
  if (opts.customUrlTemplate) return downloadFromCustomUrl(iconName, opts.customUrlTemplate)
  throw new Error('No valid icon source configured')
}

async function downloadFromIconify(iconName: string): Promise<string | null> {
  let collection = 'mdi'
  let name = iconName

  if (iconName.includes(':')) {
    const parts = iconName.split(':')
    collection = parts[0] ?? 'mdi'
    name = parts.slice(1).join(':') || iconName
  } else if (iconName.includes('-')) {
    const known = ['mdi', 'ic', 'heroicons', 'tabler', 'carbon', 'fa', 'material-symbols']
    for (const col of known) {
      if (iconName.startsWith(col + '-')) {
        collection = col
        name = iconName.substring(col.length + 1)
        break
      }
    }
  }

  const url = `https://api.iconify.design/${collection}/${name}.svg`
  const res = await fetch(url)
  if (!res.ok) {
    if (res.status === 404) return null
    throw new Error(`HTTP ${res.status}: ${res.statusText}`)
  }
  const svg = await res.text()
  if (!svg.includes('<svg')) throw new Error('Invalid SVG content')
  return svg
}

async function downloadFromCustomUrl(
  iconName: string,
  template: string
): Promise<string | null> {
  const url = template.replace('{name}', iconName)
  const res = await fetch(url)
  if (!res.ok) {
    if (res.status === 404) return null
    throw new Error(`HTTP ${res.status}: ${res.statusText}`)
  }
  const svg = await res.text()
  if (!svg.includes('<svg')) throw new Error('Invalid SVG content')
  return svg
}

export const VitePluginAutoIconify = vitePluginAutoIconify
export default vitePluginAutoIconify
