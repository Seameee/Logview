// 主题模式与 DOM 的应用。
//
// 三个模式：深色、浅色、跟随系统。`data-theme` 才是真正的开关，CSS 里两套
// daisyUI theme 都以它为选择器；localStorage 只记住用户显式选过什么。
//
// 首帧主题必须在 Vue 挂载之前就定下来，否则浅色系统会先看到一帧深色底。
// 但 CSP 是 `script-src 'self'`，不能写内联脚本，所以这一步放在 main.ts 顶部
// —— 模块脚本在首次有意义绘制之前执行，效果与 head 内联脚本相同。

export type ThemeMode = 'dark' | 'light' | 'system'

export type ResolvedTheme = 'dark' | 'light'

const STORAGE_KEY = 'logview-theme'

/** 存储不可用（隐私模式、被策略禁用）时静默退化为默认深色。 */
function readStored(): ThemeMode | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (raw === 'dark' || raw === 'light' || raw === 'system') return raw
    return null
  } catch {
    return null
  }
}

function store(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode)
  } catch {
    // 存不下不影响本次会话的行为。
  }
}

/** system 交给媒体查询解析，其余原样返回。 */
export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  if (mode !== 'system') return mode
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/** 把模式写进 DOM；返回真正生效的主题。 */
export function applyTheme(mode: ThemeMode): ResolvedTheme {
  const resolved = resolveTheme(mode)
  document.documentElement.dataset['theme'] = resolved
  document.documentElement.dataset['themeMode'] = mode
  return resolved
}

/** 读回用户上次的选择；从未选过时默认深色（终端类界面）。 */
export function loadThemeMode(): ThemeMode {
  return readStored() ?? 'dark'
}

/** 记住选择并立即应用。 */
export function setThemeMode(mode: ThemeMode): ResolvedTheme {
  store(mode)
  return applyTheme(mode)
}

/**
 * 订阅系统配色变化。
 *
 * 只在当前模式是 system 时才需要重新应用；否则系统切换与页面无关。
 * 返回取消订阅函数，组件卸载时必须调用。
 */
export function onSystemThemeChange(handler: (resolved: ResolvedTheme) => void): () => void {
  const mq = window.matchMedia('(prefers-color-scheme: dark)')
  const listener = (): void => {
    handler(mq.matches ? 'dark' : 'light')
  }
  mq.addEventListener('change', listener)
  return () => {
    mq.removeEventListener('change', listener)
  }
}
