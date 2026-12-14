// 展示格式化与筛选。
//
// 所有输出都是纯文本：时间格式、地址拼接、明细说明都不含 HTML 片段，
// 也不产生可点击的 URL（日志内容不可信，不能变成链接）。

import type { LogEvent } from './wire'

const pad2 = (n: number): string => (n < 10 ? `0${n}` : `${n}`)

interface ZonedParts {
  readonly year: string
  readonly month: string
  readonly day: string
  readonly hour: string
  readonly minute: string
  readonly second: string
  readonly ms: string
}

/**
 * zonedParts 把 Date 拆成指定时区的年月日时分秒。
 *
 * 用 Intl 的 formatToParts 而不是 getHours()：getHours() 永远按浏览器本地时区，
 * 页面上的「时区」一栏写的是服务端配置，两者必须同一个来源，否则同一个事件在
 * 列表里是 07:36、在详情里是 23:36Z，用户只能靠猜。
 *
 * 时区名无效时回退浏览器本地，而不是抛错 —— 一个拼错的环境变量不该让整屏时间消失。
 * 毫秒与时区无关，直接取 UTC 毫秒。
 */
function zonedParts(d: Date, timeZone?: string): ZonedParts {
  const options: Intl.DateTimeFormatOptions = {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }
  if (timeZone !== undefined) options.timeZone = timeZone

  let parts: Intl.DateTimeFormatPart[]
  try {
    parts = new Intl.DateTimeFormat('en-CA', options).formatToParts(d)
  } catch {
    // 无效时区（RangeError）：退回本地时区。
    return timeZone === undefined ? nativeParts(d) : zonedParts(d)
  }

  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? ''
  return {
    year: get('year'),
    month: get('month'),
    day: get('day'),
    hour: get('hour'),
    minute: get('minute'),
    second: get('second'),
    ms: `${d.getUTCMilliseconds()}`.padStart(3, '0'),
  }
}

function nativeParts(d: Date): ZonedParts {
  return {
    year: String(d.getFullYear()),
    month: pad2(d.getMonth() + 1),
    day: pad2(d.getDate()),
    hour: pad2(d.getHours()),
    minute: pad2(d.getMinutes()),
    second: pad2(d.getSeconds()),
    ms: `${d.getMilliseconds()}`.padStart(3, '0'),
  }
}

/**
 * formatTime 把 RFC3339 时间显示为 `MM-DD HH:MM:SS.mmm`。
 *
 * 传入 timeZone 时按该时区显示（服务端 LOG_TIMEZONE）；省略时用浏览器本地时区。
 * 无法解析时返回原始字符串，绝不吞掉信息。
 */
export function formatTime(value: string | null, timeZone?: string): string {
  if (value === null || value === '') return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  const t = zonedParts(d, timeZone)
  return `${t.month}-${t.day} ${t.hour}:${t.minute}:${t.second}.${t.ms}`
}

/** formatClock 只显示 `HH:MM:SS`，用于窄屏。 */
export function formatClock(value: string | null, timeZone?: string): string {
  if (value === null || value === '') return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  const t = zonedParts(d, timeZone)
  return `${t.hour}:${t.minute}:${t.second}`
}

/**
 * formatDateTime 显示完整的 `YYYY-MM-DD HH:MM:SS.mmm`，供事件详情使用。
 *
 * 与 formatTime 同一时区、同一精度，只是多一个年份 —— 详情里不再直接甩
 * 原始 RFC3339 字符串。
 */
export function formatDateTime(value: string | null, timeZone?: string): string {
  if (value === null || value === '') return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return value
  const t = zonedParts(d, timeZone)
  return `${t.year}-${t.month}-${t.day} ${t.hour}:${t.minute}:${t.second}.${t.ms}`
}

/** sourceLabel 组合地址与端口；没有地址时给出中文占位。 */
export function sourceLabel(event: LogEvent): string {
  if (event.source === null) return '未知来源'
  const port = event.source.port
  return port === null ? event.source.addr : `${event.source.addr}:${port}`
}

/**
 * displayVersion 把构建注入的版本串整理成左上角徽标的文本。
 *
 * 2.0.6 → v2.0.6；dev / 短哈希原样显示（给它们加 v 前缀只会误导）。
 */
export function displayVersion(raw: string): string {
  const v = raw.trim()
  if (v === '') return 'dev'
  if (/^v\d+\.\d/.test(v)) return v
  // 只有 2.0.6 这种语义化版本补 v；纯数字短哈希（179faa5）不能补。
  if (/^\d+\.\d/.test(v)) return `v${v}`
  return v
}

/** kindLabel 是事件类型的中文标签。 */
export function kindLabel(kind: LogEvent['kind']): string {
  switch (kind) {
    case 'connection':
      return '连接'
    case 'auth_attempt':
      return '认证尝试'
    case 'message':
      return '文本'
    case 'unknown':
      return '未知'
  }
}

/** kindClass 是类型标签的 daisyUI badge 颜色。 */
export function kindClass(kind: LogEvent['kind']): string {
  switch (kind) {
    case 'connection':
      return 'badge-info'
    case 'auth_attempt':
      return 'badge-warning'
    case 'message':
      return 'badge-ghost'
    case 'unknown':
      return 'badge-neutral'
  }
}

/** parseLabel 说明解析完整度。 */
export function parseLabel(event: LogEvent): string {
  switch (event.parseStatus) {
    case 'complete':
      return '完整'
    case 'partial':
      return '部分'
    case 'unrecognized':
      return '未识别'
  }
}

/**
 * eventBody 返回一行日志的可读正文。
 *
 * 详情关闭时服务端会清空 text 并给出 note，此时正文位置显示说明文字，
 * 让用户明白"为什么看不到"而不是以为日志为空。
 */
export function eventBody(event: LogEvent): string {
  if (event.text !== '') return event.text
  if (event.details?.note != null && event.details.note !== '') {
    return event.details.note
  }
  if (event.kind === 'connection') return '连接记录（无附加文本）'
  return '（无可见文本）'
}

/**
 * matchesQuery 做字面、区分大小写的子串筛选。
 *
 * 与服务端 FILTER_WORDS 的语义保持一致：不解释正则、不做大小写折叠，
 * 也不支持空格分隔的多关键词；用户输入的整体就是一个字面子串。
 */
export function matchesQuery(event: LogEvent, query: string): boolean {
  if (query === '') return true
  if (event.text.includes(query)) return true
  if (event.source !== null && event.source.addr.includes(query)) return true
  if (event.details?.version != null && event.details.version.includes(query)) {
    return true
  }
  return false
}
