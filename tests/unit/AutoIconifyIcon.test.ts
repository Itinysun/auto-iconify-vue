import { describe, it, expect, beforeEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import AutoIconifyIcon from '../../src/components/AutoIconifyIcon.vue'

global.fetch = vi.fn()

Object.defineProperty(window, '__autoIconifySvgCache', {
  value: new Map(),
  writable: true,
})

describe('AutoIconifyIcon', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.__autoIconifySvgCache?.clear()
  })

  it('渲染基础结构', () => {
    const wrapper = mount(AutoIconifyIcon)
    expect(wrapper.classes()).toContain('relative')
    expect(wrapper.classes()).toContain('inline-flex')
  })

  it('应用自定义 class', () => {
    const wrapper = mount(AutoIconifyIcon, { props: { class: 'my-icon' } })
    expect(wrapper.classes()).toContain('my-icon')
  })

  it('设置字符串尺寸样式', () => {
    const wrapper = mount(AutoIconifyIcon, { props: { size: '32px' } })
    expect(wrapper.attributes('style')).toContain('width: 32px')
    expect(wrapper.attributes('style')).toContain('height: 32px')
  })

  it('设置数字尺寸样式（自动追加 px）', () => {
    const wrapper = mount(AutoIconifyIcon, { props: { size: 24 } })
    expect(wrapper.attributes('style')).toContain('width: 24px')
    expect(wrapper.attributes('style')).toContain('height: 24px')
  })

  it('icon 属性优先于 name', () => {
    const wrapper = mount(AutoIconifyIcon, {
      props: { name: 'mdi:home', icon: 'mdi:star' },
    })
    expect(wrapper.vm.iconName).toBe('mdi:star')
  })

  it('无 icon 时使用 name', () => {
    const wrapper = mount(AutoIconifyIcon, { props: { name: 'mdi:heart' } })
    expect(wrapper.vm.iconName).toBe('mdi:heart')
  })

  it('fetch 成功时渲染 SVG 组件', async () => {
    const svgContent = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 2L2 22h20L12 2z"/></svg>'
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      text: async () => svgContent,
    } as Response)

    const wrapper = mount(AutoIconifyIcon, { props: { name: 'mdi:home' } })
    await vi.waitFor(() => {
      expect(wrapper.vm.isLoading).toBe(false)
    })
    expect(wrapper.vm.hasError).toBe(false)
  })

  it('XSS: 净化 SVG 中的 script 标签', async () => {
    const maliciousSvg = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert("xss")<\/script><path d="M0 0"/></svg>'
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      text: async () => maliciousSvg,
    } as Response)

    const wrapper = mount(AutoIconifyIcon, { props: { name: 'mdi:evil' } })
    await vi.waitFor(() => {
      expect(wrapper.vm.isLoading).toBe(false)
    })
    // 渲染后 DOM 中不应含 script 标签
    expect(wrapper.html()).not.toContain('<script')
  })

  it('fetch 失败（404）时显示错误状态', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({ ok: false, status: 404 } as Response)
    const wrapper = mount(AutoIconifyIcon, {
      props: { name: 'mdi:notfound', autoDownload: false },
    })
    await vi.waitFor(() => {
      expect(wrapper.vm.isLoading).toBe(false)
    })
    expect(wrapper.vm.hasError).toBe(true)
  })
})
