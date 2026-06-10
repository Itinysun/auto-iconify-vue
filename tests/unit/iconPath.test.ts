import { describe, it, expect } from 'vitest'
import { generateIconPath, parseIconName, legacyIconNameToFileName } from '../../src/utils/iconPath'

describe('parseIconName', () => {
  it('解析冒号分隔符', () => {
    expect(parseIconName('mdi:home')).toEqual({ library: 'mdi', name: 'home' })
    expect(parseIconName('heroicons:heart-20-solid')).toEqual({ library: 'heroicons', name: 'heart-20-solid' })
  })

  it('解析连字符分隔符（已知库）', () => {
    expect(parseIconName('mdi-home')).toEqual({ library: 'mdi', name: 'home' })
    expect(parseIconName('fa-user')).toEqual({ library: 'fa', name: 'user' })
    expect(parseIconName('heroicons-heart-20-solid')).toEqual({ library: 'heroicons', name: 'heart-20-solid' })
  })

  it('未知库回退为 custom', () => {
    expect(parseIconName('unknown-icon-name')).toEqual({ library: 'custom', name: 'unknown-icon-name' })
    expect(parseIconName('some-custom-icon')).toEqual({ library: 'custom', name: 'some-custom-icon' })
  })

  it('空字符串返回 unknown', () => {
    expect(parseIconName('')).toEqual({ library: 'unknown', name: 'unknown' })
  })

  it('单个词返回 custom', () => {
    expect(parseIconName('icon')).toEqual({ library: 'custom', name: 'icon' })
  })
})

describe('generateIconPath', () => {
  it('默认生成按库分文件夹路径', () => {
    expect(generateIconPath('mdi:home')).toEqual({
      library: 'mdi', name: 'home', fileName: 'home.svg', fullPath: '/icons/mdi/home.svg',
    })
  })

  it('organizeByLibrary=false 生成扁平路径', () => {
    expect(generateIconPath('mdi:home', { organizeByLibrary: false })).toEqual({
      library: 'mdi', name: 'home', fileName: 'home.svg', fullPath: '/icons/mdi-home.svg',
    })
  })

  it('organizeByLibrary=true 生成分文件夹路径', () => {
    expect(generateIconPath('mdi:home', { organizeByLibrary: true })).toEqual({
      library: 'mdi', name: 'home', fileName: 'home.svg', fullPath: '/icons/mdi/home.svg',
    })
  })

  it('支持自定义 iconPathPrefix', () => {
    expect(generateIconPath('mdi:home', { iconPathPrefix: '/assets/icons' })).toEqual({
      library: 'mdi', name: 'home', fileName: 'home.svg', fullPath: '/assets/icons/mdi/home.svg',
    })
  })

  it('净化不安全字符', () => {
    expect(generateIconPath('test:icon/with:unsafe<chars>', { organizeByLibrary: true })).toEqual({
      library: 'test', name: 'icon/with:unsafe<chars>', fileName: 'icon-with-unsafe-chars.svg',
      fullPath: '/icons/test/icon-with-unsafe-chars.svg',
    })
  })

  it('处理复杂路径名称', () => {
    expect(generateIconPath('heroicons:outline/heart-20-solid')).toEqual({
      library: 'heroicons', name: 'outline/heart-20-solid',
      fileName: 'outline-heart-20-solid.svg',
      fullPath: '/icons/heroicons/outline-heart-20-solid.svg',
    })
  })

  it('处理 organizeByLibrary=true 的复杂名称', () => {
    expect(generateIconPath('heroicons:outline/heart-20-solid', { organizeByLibrary: true })).toEqual({
      library: 'heroicons', name: 'outline/heart-20-solid',
      fileName: 'outline-heart-20-solid.svg',
      fullPath: '/icons/heroicons/outline-heart-20-solid.svg',
    })
  })

  it('处理自定义库名称', () => {
    expect(generateIconPath('my-custom-icon', { organizeByLibrary: true })).toEqual({
      library: 'custom', name: 'my-custom-icon', fileName: 'my-custom-icon.svg',
      fullPath: '/icons/custom/my-custom-icon.svg',
    })
  })
})

describe('legacyIconNameToFileName', () => {
  it('将冒号替换为连字符', () => {
    expect(legacyIconNameToFileName('mdi:home')).toBe('mdi-home')
    expect(legacyIconNameToFileName('heroicons:heart-20-solid')).toBe('heroicons-heart-20-solid')
    expect(legacyIconNameToFileName('fa:solid:user')).toBe('fa-solid-user')
  })

  it('无冒号时原样返回', () => {
    expect(legacyIconNameToFileName('mdi-home')).toBe('mdi-home')
    expect(legacyIconNameToFileName('icon')).toBe('icon')
  })
})
