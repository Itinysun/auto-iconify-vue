export interface IconPathConfig {
  iconPathPrefix?: string
  organizeByLibrary?: boolean
}

export interface IconPathInfo {
  library: string
  name: string
  fileName: string
  fullPath: string
}

export function parseIconName(iconName: string): { library: string; name: string } {
  if (!iconName) return { library: 'unknown', name: 'unknown' }

  if (iconName.includes(':')) {
    const colonIndex = iconName.indexOf(':')
    const library = iconName.substring(0, colonIndex) || 'unknown'
    const name = iconName.substring(colonIndex + 1) || iconName
    return { library, name }
  }

  const commonLibraries = [
    'mdi', 'fa', 'fas', 'far', 'fab', 'heroicons', 'lucide', 'tabler',
    'feather', 'bootstrap', 'material', 'ant-design', 'carbon', 'fluent',
    'iconify', 'simple-icons', 'devicons',
  ]
  for (const lib of commonLibraries) {
    if (iconName.startsWith(lib + '-')) {
      return { library: lib, name: iconName.substring(lib.length + 1) }
    }
  }

  return { library: 'custom', name: iconName }
}

function sanitizeFileName(name: string): string {
  return name
    .replace(/[:/\\<>"|?*]/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function generateIconPath(iconName: string, config: IconPathConfig = {}): IconPathInfo {
  const { iconPathPrefix = '/icons', organizeByLibrary = true } = config
  const { library, name } = parseIconName(iconName)
  const fileName = `${sanitizeFileName(name)}.svg`

  const fullPath = organizeByLibrary
    ? `${iconPathPrefix}/${sanitizeFileName(library)}/${fileName}`
    : `${iconPathPrefix}/${sanitizeFileName(library)}-${sanitizeFileName(name)}.svg`

  return { library, name, fileName, fullPath }
}

/** @deprecated 使用 generateIconPath 代替 */
export function legacyIconNameToFileName(iconName: string): string {
  return iconName.replace(/:/g, '-')
}
