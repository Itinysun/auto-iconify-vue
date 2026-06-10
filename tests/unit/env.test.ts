import { describe, it, expect, vi, afterEach } from 'vitest'
import { defaultIsDevelopment, createEnvironmentDetector, getEnvironmentMode, createPriorityEnvironmentDetector } from '../../src/utils/env'

describe('defaultIsDevelopment', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('在 NODE_ENV=development 时返回 true', () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'development' } })
    expect(defaultIsDevelopment()).toBe(true)
  })

  it('在 NODE_ENV=production 时返回 false（无 localhost）', () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'production' } })
    Object.defineProperty(window, 'location', {
      value: { hostname: 'example.com' },
      writable: true,
      configurable: true,
    })
    expect(defaultIsDevelopment()).toBe(false)
  })

  it('在 hostname=localhost 时返回 true', () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'production' } })
    Object.defineProperty(window, 'location', {
      value: { hostname: 'localhost' },
      writable: true,
      configurable: true,
    })
    expect(defaultIsDevelopment()).toBe(true)
  })

  it('在 hostname=127.0.0.1 时返回 true', () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'production' } })
    Object.defineProperty(window, 'location', {
      value: { hostname: '127.0.0.1' },
      writable: true,
      configurable: true,
    })
    expect(defaultIsDevelopment()).toBe(true)
  })
})

describe('createEnvironmentDetector', () => {
  it('使用自定义函数时返回自定义函数', () => {
    const custom = () => true
    expect(createEnvironmentDetector(custom)).toBe(custom)
  })

  it('无自定义时返回 defaultIsDevelopment', () => {
    const detector = createEnvironmentDetector()
    expect(typeof detector).toBe('function')
  })
})

describe('createPriorityEnvironmentDetector', () => {
  it('使用第一个 truthy 检测器', () => {
    const detector = createPriorityEnvironmentDetector(() => false, () => true)
    expect(detector()).toBe(false)
  })

  it('全为 undefined 时回退到 defaultIsDevelopment', () => {
    const detector = createPriorityEnvironmentDetector(undefined, undefined)
    expect(typeof detector()).toBe('boolean')
  })
})

describe('getEnvironmentMode', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('在 NODE_ENV=development 时返回 development', () => {
    vi.stubGlobal('process', { env: { NODE_ENV: 'development' } })
    expect(getEnvironmentMode()).toBe('development')
  })

  it('无 process 时返回 production', () => {
    vi.stubGlobal('process', undefined)
    Object.defineProperty(window, 'location', {
      value: { hostname: 'example.com' },
      writable: true,
      configurable: true,
    })
    expect(getEnvironmentMode()).toBe('production')
  })
})
