import { describe, it, expect, beforeEach } from 'vitest'
import { IconCacheManager } from '../../src/utils/iconCache'
import { IconStatus } from '../../src/types'

const localStorageMock = (() => {
  let store: Record<string, string> = {}
  return {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value },
    removeItem: (key: string) => { delete store[key] },
    clear: () => { store = {} },
  }
})()

Object.defineProperty(window, 'localStorage', { value: localStorageMock })

describe('IconCacheManager', () => {
  let cache: IconCacheManager

  beforeEach(() => {
    localStorageMock.clear()
    cache = new IconCacheManager({ cacheExpireTime: 1000, storageKey: 'test-cache' })
  })

  it('设置并获取缓存条目', () => {
    cache.set('mdi:home', { status: IconStatus.EXISTS })
    const entry = cache.get('mdi:home')
    expect(entry?.status).toBe(IconStatus.EXISTS)
  })

  it('markAsExists 设置状态和 SVG', () => {
    cache.markAsExists('mdi:home', '<svg/>')
    expect(cache.getSvgContent('mdi:home')).toBe('<svg/>')
    expect(cache.isKnownToExist('mdi:home')).toBe(true)
  })

  it('markAsDownloading 关联 Promise', () => {
    const p = Promise.resolve({ success: true, message: '', exists: true })
    cache.markAsDownloading('mdi:home', p)
    expect(cache.isDownloading('mdi:home')).toBe(true)
    expect(cache.getDownloadPromise('mdi:home')).toBe(p)
  })

  it('markAsDownloaded 清除 downloadPromise', () => {
    const p = Promise.resolve({ success: true, message: '', exists: true })
    cache.markAsDownloading('mdi:home', p)
    cache.markAsDownloaded('mdi:home', '<svg/>')
    expect(cache.isDownloading('mdi:home')).toBe(false)
    expect(cache.getDownloadPromise('mdi:home')).toBeUndefined()
  })

  it('markAsFailed 设置错误信息', () => {
    cache.markAsFailed('mdi:home', 'network error')
    expect(cache.hasFailed('mdi:home')).toBe(true)
    expect(cache.get('mdi:home')?.error).toBe('network error')
  })

  it('canRetryFailedDownload 在冷却期内返回 false', () => {
    cache.markAsFailed('mdi:home', 'err')
    expect(cache.canRetryFailedDownload('mdi:home', 30000)).toBe(false)
  })

  it('clear 单个条目', () => {
    cache.markAsExists('mdi:home')
    cache.markAsExists('mdi:star')
    cache.clear('mdi:home')
    expect(cache.get('mdi:home')).toBeUndefined()
    expect(cache.get('mdi:star')).toBeTruthy()
  })

  it('clear 全部条目', () => {
    cache.markAsExists('mdi:a')
    cache.markAsExists('mdi:b')
    cache.clear()
    expect(cache.getStats().total).toBe(0)
  })

  it('getStats 返回正确计数', () => {
    cache.markAsExists('i1')
    cache.markAsDownloading('i2', Promise.resolve({ success: true, message: '', exists: true }))
    cache.markAsDownloaded('i3')
    cache.markAsFailed('i4', 'e')
    const stats = cache.getStats()
    expect(stats).toEqual({ total: 4, exists: 1, downloading: 1, downloaded: 1, failed: 1, unknown: 0 })
  })

  it('持久化到 localStorage 并恢复', () => {
    cache.markAsExists('mdi:persist', '<svg/>')
    const cache2 = new IconCacheManager({ cacheExpireTime: 1000, storageKey: 'test-cache' })
    expect(cache2.get('mdi:persist')?.status).toBe(IconStatus.EXISTS)
  })

  it('过期条目恢复为 UNKNOWN', async () => {
    const shortCache = new IconCacheManager({ cacheExpireTime: 1, storageKey: 'test-expire' })
    shortCache.markAsExists('mdi:expire')
    await new Promise(r => setTimeout(r, 10))
    expect(shortCache.get('mdi:expire')?.status).toBe(IconStatus.UNKNOWN)
  })
})
