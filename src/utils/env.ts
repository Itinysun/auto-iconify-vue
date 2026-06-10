export type EnvironmentDetector = () => boolean

type NodeGlobal = typeof globalThis & {
  process?: { env?: { NODE_ENV?: string } }
}

export function defaultIsDevelopment(): boolean {
  const g = globalThis as NodeGlobal
  if (g.process?.env?.NODE_ENV === 'development') {
    return true
  }
  if (typeof window !== 'undefined' && window.location) {
    const { hostname } = window.location
    if (
      hostname === 'localhost' ||
      hostname === '127.0.0.1' ||
      hostname.startsWith('192.168.')
    ) {
      return true
    }
  }
  return false
}

export function defaultIsProduction(): boolean {
  return !defaultIsDevelopment()
}

export function getEnvironmentMode(): string {
  const g = globalThis as NodeGlobal
  if (g.process?.env?.NODE_ENV) {
    return g.process.env.NODE_ENV
  }
  return 'production'
}

export function createEnvironmentDetector(
  customDetector?: EnvironmentDetector
): EnvironmentDetector {
  return customDetector ?? defaultIsDevelopment
}

export function createPriorityEnvironmentDetector(
  ...detectors: (EnvironmentDetector | undefined)[]
): EnvironmentDetector {
  return () => {
    for (const detector of detectors) {
      if (detector) return detector()
    }
    return defaultIsDevelopment()
  }
}

export function debugEnvironmentDetection(customDetector?: EnvironmentDetector): void {
  console.group('🔍 AutoIconify 环境检测信息')
  console.log('当前环境模式:', getEnvironmentMode())
  const isUsingCustomDetector = typeof customDetector === 'function'
  const detector = customDetector ?? defaultIsDevelopment
  console.log('使用自定义环境检测:', isUsingCustomDetector ? '是' : '否')
  console.log('最终检测结果:', detector() ? '开发环境' : '生产环境')
  console.groupEnd()
}
