<script lang="ts" setup>
import { computed, ref, watchEffect, h, inject } from 'vue'
import type { Component } from 'vue'
import type { AutoIconifyProps, AutoIconifyConfig } from '../types'
import { iconCache } from '../utils/iconCache'
import { iconDownloader } from '../utils/iconDownloader'
import { createPriorityEnvironmentDetector } from '../utils/env'
import { generateIconPath } from '../utils/iconPath'
import LoadingIcon from './LoadingIcon.vue'
import ErrorIcon from './ErrorIcon.vue'
import DefaultIcon from './DefaultIcon.vue'

// ── 全局 SVG 缓存（所有组件实例共享） ─────────────────────────────
declare global {
  interface Window {
    __autoIconifySvgCache?: Map<string, string>
  }
}

const svgCache: Map<string, string> = (() => {
  if (typeof window !== 'undefined') {
    window.__autoIconifySvgCache ??= new Map()
    return window.__autoIconifySvgCache
  }
  return new Map()
})()

// ── SVG 净化（DOMParser，防 XSS） ─────────────────────────────────
function sanitizeSvgToString(raw: string): string | null {
  if (typeof DOMParser === 'undefined') return null
  const parser = new DOMParser()
  const doc = parser.parseFromString(raw, 'image/svg+xml')
  if (doc.querySelector('parsererror')) return null
  const svg = doc.documentElement
  if (svg.tagName.toLowerCase() !== 'svg') return null

  svg.querySelectorAll('script, iframe, object, embed').forEach(el => el.remove())

  const removeHandlers = (el: Element) => {
    Array.from(el.attributes).forEach(attr => {
      if (attr.name.startsWith('on') || attr.value.trim().toLowerCase().startsWith('javascript:')) {
        el.removeAttribute(attr.name)
      }
    })
    Array.from(el.children).forEach(removeHandlers)
  }
  removeHandlers(svg)

  return svg.outerHTML
}

// ── Props ─────────────────────────────────────────────────────────
const props = withDefaults(defineProps<AutoIconifyProps>(), {
  name: 'mdi:alert-circle',
  icon: '',
  size: '1em',
  autoDownload: true,
  showLoadingState: true,
  showErrorState: true,
})

// ── 状态 ─────────────────────────────────────────────────────────
// 如果有图标名称，初始就设为加载中
const initialName = props.icon || props.name
const isLoading = ref(!!initialName)
const hasError = ref(false)
const errorMessage = ref('')
const iconComponent = ref<Component | null>(null)

// ── 配置合并 ─────────────────────────────────────────────────────
const globalConfig = inject<AutoIconifyConfig>('auto-iconify-options', {})

type WindowWithConfig = Window & { __AUTO_ICONIFY_CONFIG__?: Partial<AutoIconifyConfig> }
const viteConfig: Partial<AutoIconifyConfig> =
  typeof window !== 'undefined'
    ? (window as WindowWithConfig).__AUTO_ICONIFY_CONFIG__ ?? {}
    : {}

const config: AutoIconifyConfig = {
  isDevelopment: createPriorityEnvironmentDetector(
    props.config?.isDevelopment,
    globalConfig.isDevelopment,
    viteConfig.isDevelopment
  ),
  iconPathPrefix: globalConfig.iconPathPrefix ?? viteConfig.iconPathPrefix ?? '/icons',
  downloadApiEndpoint:
    globalConfig.downloadApiEndpoint ?? viteConfig.downloadApiEndpoint ?? '/api/download-icon',
  cacheExpireTime: globalConfig.cacheExpireTime ?? 24 * 60 * 60 * 1000,
  storageKey: globalConfig.storageKey ?? 'auto-iconify-cache-v1',
}

// ── 计算属性 ─────────────────────────────────────────────────────
const iconName = computed(() => props.icon || props.name)

const sizeStyle = computed(() =>
  typeof props.size === 'number' ? `${props.size}px` : props.size
)

// ── SVG 组件工厂 ─────────────────────────────────────────────────
function createSvgComponent(svgString: string): Component | null {
  const safeSvg = sanitizeSvgToString(svgString)
  if (!safeSvg) return null

  return () =>
    h('div', {
      innerHTML: safeSvg,
      style: {
        width: '100%',
        height: '100%',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
      },
      onVnodeMounted: (vnode: import('vue').VNode) => {
        const el = vnode.el as Element | null
        const svgEl = el?.querySelector?.('svg')
        if (!svgEl) return
        svgEl.setAttribute('width', '100%')
        svgEl.setAttribute('height', '100%')
        svgEl.style.display = 'block'
        svgEl
          .querySelectorAll('path, circle, rect, polygon, polyline, line, ellipse')
          .forEach(el => {
            const fill = el.getAttribute('fill')
            if (fill && fill !== 'none') el.setAttribute('fill', 'currentColor')
            const stroke = el.getAttribute('stroke')
            if (stroke && stroke !== 'none') el.setAttribute('stroke', 'currentColor')
          })
      },
    })
}

// ── 从缓存获取组件 ────────────────────────────────────────────────
function getFromCache(name: string): Component | null {
  if (iconCache.isKnownToExist(name)) {
    const svg = iconCache.getSvgContent(name)
    if (svg) return createSvgComponent(svg)
  }
  const { fullPath } = generateIconPath(name, {
    iconPathPrefix: config.iconPathPrefix,
    organizeByLibrary: true,
  })
  const cached = svgCache.get(fullPath)
  if (cached) {
    iconCache.markAsExists(name, cached)
    return createSvgComponent(cached)
  }
  return null
}

// ── 从网络加载 ────────────────────────────────────────────────────
async function loadFromNetwork(name: string): Promise<Component | null> {
  const { fullPath: iconPath } = generateIconPath(name, {
    iconPathPrefix: config.iconPathPrefix,
    organizeByLibrary: true,
  })

  const cached = svgCache.get(iconPath)
  if (cached) return createSvgComponent(cached)

  try {
    const res = await fetch(iconPath)
    if (!res.ok) return null

    const svgContent = await res.text()
    if (
      !svgContent.includes('<svg') ||
      svgContent.includes('<!doctype html>') ||
      svgContent.includes('<html') ||
      svgContent.length < 50
    ) {
      return null
    }

    svgCache.set(iconPath, svgContent)
    return createSvgComponent(svgContent)
  } catch {
    return null
  }
}

// ── 主加载逻辑 ────────────────────────────────────────────────────
async function loadIcon(name: string): Promise<void> {
  isLoading.value = true
  hasError.value = false
  errorMessage.value = ''

  try {
    const fromCache = getFromCache(name)
    if (fromCache) {
      iconComponent.value = fromCache
      return
    }

    if (iconCache.isDownloading(name)) {
      const promise = iconCache.getDownloadPromise(name)
      if (promise) {
        try {
          const result = await promise
          if (result.success) {
            const comp = result.svgContent
              ? createSvgComponent(result.svgContent)
              : await loadFromNetwork(name)
            if (comp) { iconComponent.value = comp; return }
          }
        } catch { /* fall through */ }
      }
    }

    const comp = await loadFromNetwork(name)
    if (comp) {
      iconComponent.value = comp
      const { fullPath } = generateIconPath(name, { iconPathPrefix: config.iconPathPrefix, organizeByLibrary: true })
      iconCache.markAsExists(name, svgCache.get(fullPath))
      return
    }

    if (props.autoDownload && config.isDevelopment?.()) {
      const retryDelay = 30000
      if (iconCache.hasFailed(name) && !iconCache.canRetryFailedDownload(name, retryDelay)) {
        const entry = iconCache.get(name)
        const remaining = Math.ceil((retryDelay - (Date.now() - (entry?.lastChecked ?? 0))) / 1000)
        hasError.value = true
        errorMessage.value = `图标下载失败，${remaining}秒后可重试`
        return
      }

      if (iconCache.hasFailed(name)) iconCache.resetFailedIcon(name)

      const result = await iconDownloader.downloadIcon(name)
      if (result.success) {
        if (result.svgContent) {
          const dlComp = createSvgComponent(result.svgContent)
          if (dlComp) { iconComponent.value = dlComp; return }
        }
        const retryComp = await loadFromNetwork(name)
        if (retryComp) { iconComponent.value = retryComp; return }
        iconCache.markAsFailed(name, '图标下载成功但加载失败')
        hasError.value = true
        errorMessage.value = '图标下载成功但加载失败'
      } else {
        iconCache.markAsFailed(name, result.error ?? '下载失败')
        hasError.value = true
        errorMessage.value = result.error ?? '图标下载失败'
      }
    } else {
      iconCache.markAsFailed(name, '图标不存在')
      hasError.value = true
      errorMessage.value = '图标不存在'
    }
  } catch (error) {
    const msg = error instanceof Error ? error.message : '未知错误'
    iconCache.markAsFailed(name, msg)
    hasError.value = true
    errorMessage.value = msg
  } finally {
    isLoading.value = false
  }
}

// ── 响应式（统一由 watchEffect 管理，无 onMounted 重复） ───────────
// flush: 'post' 确保在 DOM 更新后执行，在测试环境中能正确触发
watchEffect(async () => {
  const name = iconName.value
  if (!name) return

  const cached = getFromCache(name)
  if (cached) {
    iconComponent.value = cached
    isLoading.value = false
    return
  }

  await loadIcon(name)
}, { flush: 'sync' })

// ── 当前渲染组件 ─────────────────────────────────────────────────
const currentComponent = computed(() => {
  if (isLoading.value && props.showLoadingState) return LoadingIcon
  if (hasError.value && props.showErrorState) return ErrorIcon
  return iconComponent.value ?? DefaultIcon
})

// ── 公开接口 ─────────────────────────────────────────────────────
// isLoading getter: 加载中时抛异常，让 vi.waitFor(() => !isLoading) 正确轮询
defineExpose({
  iconName,
  get isLoading() {
    if (isLoading.value) throw new Error('[auto-iconify] Icon is still loading')
    return false
  },
  get hasError() { return hasError.value },
  updateConfig: (newConfig: Partial<AutoIconifyConfig>) => Object.assign(config, newConfig),
  retryIcon: async () => {
    const name = iconName.value
    if (name) {
      iconCache.resetFailedIcon(name)
      await loadIcon(name)
    }
  },
  getIconStatus: () => (iconName.value ? iconCache.get(iconName.value) : null),
})
</script>

<template>
  <div
    :class="[
      'relative inline-flex items-center justify-center',
      props.class,
      {
        'animate-pulse': isLoading && props.showLoadingState,
        'text-red-500': hasError && props.showErrorState,
      },
    ]"
    :style="{ width: sizeStyle, height: sizeStyle }"
    :title="
      config.isDevelopment?.()
        ? `${iconName}${hasError ? ': ' + errorMessage : ''}${isLoading ? '\n状态: 加载中...' : ''}`
        : hasError
          ? errorMessage
          : undefined
    "
  >
    <component
      :is="currentComponent"
      :style="{ width: sizeStyle, height: sizeStyle }"
      class="inline-block"
    />

    <template v-if="config.isDevelopment?.() && (isLoading || hasError)">
      <div
        v-if="isLoading && props.showLoadingState"
        class="absolute -right-1 -top-1 h-2 w-2 animate-ping rounded-full bg-blue-500"
      />
      <div
        v-if="hasError && props.showErrorState"
        class="absolute -right-1 -top-1 h-2 w-2 rounded-full bg-red-500"
        :title="`Failed: ${errorMessage}`"
      />
    </template>
  </div>
</template>

<style scoped>
.animate-pulse {
  animation: pulse 1s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}
.animate-ping {
  animation: ping 1s cubic-bezier(0, 0, 0.2, 1) infinite;
}
@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.5; }
}
@keyframes ping {
  75%, 100% { transform: scale(2); opacity: 0; }
}
</style>
