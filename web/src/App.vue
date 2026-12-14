<script setup lang="ts">
// 日志查看器主界面。
//
// 数据流：StreamClient → EventWindow（有界）→ 计算属性筛选 → 列表渲染。
// 所有渲染都经过文本插值；本组件不持有任何 HTML 字符串。
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import LogRow from './components/LogRow.vue'
import ThemeToggle from './components/ThemeToggle.vue'
import { displayVersion, formatDateTime, matchesQuery } from './lib/format'
import { StreamClient } from './lib/stream'
import type { StreamPhase } from './lib/stream'
import {
  applyTheme,
  loadThemeMode,
  onSystemThemeChange,
  setThemeMode,
} from './lib/theme'
import type { ThemeMode } from './lib/theme'
import { EventWindow } from './lib/window'
import { parseVersion } from './lib/wire'
import type { LogEvent, PrivacyInfo, SourceStatus } from './lib/wire'

const window_ = new EventWindow()

const events = ref<readonly LogEvent[]>([])
const privacy = ref<PrivacyInfo | null>(null)
const source = ref<SourceStatus | null>(null)
const phase = ref<StreamPhase>('connecting')
const resetReason = ref<string | null>(null)
const lastError = ref<string | null>(null)

const query = ref('')
const follow = ref(true)
const selectedId = ref<string | null>(null)
const themeMode = ref<ThemeMode>(loadThemeMode())
const scroller = ref<HTMLElement | null>(null)
const listWrap = ref<HTMLElement | null>(null)
const newBelow = ref(0)

const filtered = computed(() => {
  const q = query.value
  if (q === '') return events.value
  return events.value.filter((e) => matchesQuery(e, q))
})

const selected = computed<LogEvent | null>(() => {
  const id = selectedId.value
  if (id === null) return null
  return events.value.find((e) => e.id === id) ?? null
})

const selectedSource = computed(() => {
  const e = selected.value
  if (e === null || e.source === null) return '未知'
  const { addr, port } = e.source
  return port === null ? addr : `${addr}:${port}`
})

const isNarrow = ref(false)

// 版本号来自 /api/version（构建时 -ldflags 注入二进制）。拿不到时保持 dev，
// 不让一个次要信息阻塞页面。
const appVersion = ref('dev')
const appRevision = ref<string | null>(null)
const versionLabel = computed(() => displayVersion(appVersion.value))
let versionAbort: AbortController | null = null

async function loadVersion(): Promise<void> {
  versionAbort = new AbortController()
  try {
    const res = await fetch('/api/version', {
      signal: versionAbort.signal,
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return
    const info = parseVersion(await res.json())
    appVersion.value = info.version
    appRevision.value = info.revision
  } catch {
    // 旧服务端或网络问题：保持 dev，不弹错。
  }
}

// 显示时区：与 meta 行「时区」一栏和详情里的时间同源。privacy 还没到（SSE 首帧
// 之前）时用服务端默认 UTC；snapshot 到达后会立刻变成 LOG_TIMEZONE 的值。
const displayTimeZone = computed(() => privacy.value?.timeZone ?? 'UTC')

const statusLabel = computed(() => {
  const st = source.value
  if (st === null) return '连接中'
  switch (st.state) {
    case 'connecting':
      return '连接中'
    case 'live':
      return '实时'
    case 'reconnecting':
      return '重连中'
    case 'unreadable':
      return '不可读'
  }
})

const statusClass = computed(() => {
  const st = source.value
  if (st === null) return 'chip--idle'
  switch (st.state) {
    case 'connecting':
      return 'chip--idle'
    case 'live':
      return 'chip--live'
    case 'reconnecting':
      return 'chip--warn'
    case 'unreadable':
      return 'chip--error'
  }
})

const connectionClass = computed(() => {
  switch (phase.value) {
    case 'open':
      return 'chip--live'
    case 'connecting':
      return 'chip--warn'
    case 'closed':
      return 'chip--error'
  }
})

function sync() {
  events.value = [...window_.events]
}

function scrollToBottom() {
  const el = scroller.value
  if (el === null) return
  el.scrollTop = el.scrollHeight
  newBelow.value = 0
}

const client = new StreamClient('/api/stream', {
  onSnapshot: (snap) => {
    privacy.value = snap.privacy
    source.value = snap.source
    resetReason.value = snap.reason
    window_.replace(snap.events)
    sync()
    if (follow.value) void nextTick(scrollToBottom)
  },
  onStatus: (st) => {
    source.value = st.source
  },
  onLog: (event) => {
    window_.append(event)
    const st = source.value
    if (st !== null && st.state !== 'live') {
      source.value = { state: 'live', message: null, since: st.since }
    }
    sync()
    if (follow.value) {
      void nextTick(scrollToBottom)
    } else {
      newBelow.value += 1
    }
  },
  onPhase: (p) => {
    phase.value = p
    if (p === 'open') lastError.value = null
  },
  onError: (message) => {
    lastError.value = message
  },
})

// 用户向上滚动即暂停跟随；回到底部自动恢复。
function onScroll() {
  const el = scroller.value
  if (el === null) return
  const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 24
  if (atBottom) {
    if (!follow.value) {
      follow.value = true
      newBelow.value = 0
    }
  } else if (follow.value) {
    follow.value = false
  }
}

function toggleFollow() {
  follow.value = !follow.value
  if (follow.value) void nextTick(scrollToBottom)
}

// 详情就地展开在该行下方。再点同一行收起，点别的行则搬过去。
function select(event: LogEvent) {
  if (selectedId.value === event.id) {
    selectedId.value = null
    return
  }
  selectedId.value = event.id
  void nextTick(revealSelected)
}

function closeDetail() {
  selectedId.value = null
}

// 不调用 scrollIntoView：详情块较高时它会把整个列表上推，被点的那一行就从
// 鼠标底下移走，刚出现的关闭按钮也就点不到了。只在该行已经贴着视口底部、
// 详情会被截断时，补最小的一段滚动。
function revealSelected() {
  const wrap = listWrap.value
  const el = scroller.value
  if (wrap === null || el === null || selectedId.value === null) return
  const row = wrap.querySelector<HTMLElement>('.row.is-selected')
  if (row === null) return

  const rowBox = row.getBoundingClientRect()
  const viewportBottom = window.innerHeight - 8
  if (rowBox.bottom > viewportBottom) {
    el.scrollTop += rowBox.bottom - viewportBottom
  }
}

function onThemeChange(mode: ThemeMode) {
  themeMode.value = mode
  setThemeMode(mode)
}

// 键盘：Esc 关闭详情，f 切换跟随，/ 聚焦筛选框。
function onKeydown(e: KeyboardEvent) {
  const target = e.target
  const inField =
    target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement
  if (e.key === 'Escape') {
    selectedId.value = null
    if (inField && target instanceof HTMLElement) target.blur()
    return
  }
  if (inField) return
  if (e.key === 'f') {
    e.preventDefault()
    toggleFollow()
  }
  if (e.key === '/') {
    e.preventDefault()
    const el = document.getElementById('log-filter')
    if (el instanceof HTMLInputElement) el.focus()
  }
}

function measure() {
  isNarrow.value = window.innerWidth < 640
}

let stopSystemTheme: (() => void) | null = null

onMounted(() => {
  // main.ts 已经在挂载前应用过一次，这里只是保证 DOM 与 state 一致。
  applyTheme(themeMode.value)
  stopSystemTheme = onSystemThemeChange(() => {
    if (themeMode.value === 'system') applyTheme('system')
  })
  void loadVersion()
  measure()
  window.addEventListener('keydown', onKeydown)
  window.addEventListener('resize', measure)
  client.start()
})

// 组件销毁时断开 SSE 并移除监听器：不留后台连接与计时器。
onBeforeUnmount(() => {
  client.close()
  stopSystemTheme?.()
  versionAbort?.abort()
  window.removeEventListener('keydown', onKeydown)
  window.removeEventListener('resize', measure)
})

watch(filtered, () => {
  if (follow.value) void nextTick(scrollToBottom)
})

// 快照被重置时清掉可能已不存在的选中项。
watch(events, (list) => {
  const id = selectedId.value
  if (id !== null && !list.some((e) => e.id === id)) selectedId.value = null
})
</script>

<template>
  <div class="app">
    <header class="bar">
      <div class="brand">
        <span class="brand__name">Logview</span>
        <span class="brand__mark" :title="appRevision ? `commit ${appRevision}` : '版本号未注入'">{{ versionLabel }}</span>
      </div>

      <span data-testid="status" class="chip" :class="connectionClass">
        <span class="chip__dot" aria-hidden="true" />
        <span class="chip__label">
          {{ phase === 'open' ? '已连接' : phase === 'connecting' ? '连接中' : '已断开' }}
        </span>
      </span>

      <span class="chip" :class="statusClass" title="日志源状态">
        <span class="chip__dot" aria-hidden="true" />
        <span class="chip__label">源：{{ statusLabel }}</span>
      </span>

      <label class="search">
        <span class="search__slash" aria-hidden="true">/</span>
        <input
          id="log-filter"
          v-model="query"
          type="search"
          placeholder="字面筛选（区分大小写）"
          aria-label="按字面筛选日志"
          autocomplete="off"
          spellcheck="false"
        />
      </label>

      <button
        type="button"
        class="btn"
        :class="{ 'btn--on': follow }"
        :aria-pressed="follow"
        title="快捷键：f"
        @click="toggleFollow"
      >
        {{ follow ? '跟随中' : '已暂停' }}
      </button>

      <ThemeToggle :mode="themeMode" @change="onThemeChange" />
    </header>

    <div class="meta">
      <span>{{ filtered.length }} / {{ events.length }} 条</span>
      <span v-if="window_.evicted > 0">已淘汰 {{ window_.evicted }} 条</span>
      <template v-if="privacy !== null">
        <span class="meta__sep" aria-hidden="true">·</span>
        <span>IP 掩码：<b>{{ privacy.anonymizeMode }}</b></span>
        <span v-if="privacy.filterWordCount > 0">关键词 <b>{{ privacy.filterWordCount }}</b> 个</span>
        <span>详情：<b>{{ privacy.detailsExposed ? '已公开' : '已隐藏' }}</b></span>
        <span class="meta__sep" aria-hidden="true">·</span>
        <span :title="privacy.timeZoneExplicit ? '由 LOG_TIMEZONE 显式指定' : '未指定 LOG_TIMEZONE，默认 UTC'">
          时区：<b>{{ privacy.timeZone }}</b>{{ privacy.timeZoneExplicit ? '' : '（默认）' }}
        </span>
      </template>
    </div>

    <!-- 历史不完整的提示已按需求移除；详情已公开的提示也已移除（状态仍在上面 meta 行）。 -->
    <template v-if="resetReason !== null || lastError !== null">
      <p v-if="resetReason !== null" class="notice">
        <span class="notice__icon" aria-hidden="true">!</span>
        <span>{{ resetReason }}</span>
      </p>
      <p v-if="lastError !== null" class="notice notice--error">
        <span class="notice__icon" aria-hidden="true">!</span>
        <span>连接问题：{{ lastError }}（正在自动重连）</span>
      </p>
    </template>

    <main ref="listWrap" class="list-wrap">
      <ol
        ref="scroller"
        class="list"
        tabindex="0"
        aria-label="日志列表"
        aria-live="polite"
        aria-relevant="additions"
        @scroll.passive="onScroll"
      >
        <template v-for="event in filtered" :key="event.id">
          <LogRow
            :event="event"
            :compact="isNarrow"
            :time-zone="displayTimeZone"
            :selected="event.id === selectedId"
            @select="select(event)"
            @close="closeDetail"
          />

          <!-- 详情就地展开在这一行下面：上面的行不动，下面的行往下让。 -->
          <li v-if="event.id === selectedId" class="detail" aria-label="事件详情">
            <div class="detail__inner">
              <h2 class="detail__title">事件详情</h2>
              <dl class="kv">
                <dt>时间</dt>
                <dd :title="event.timestamp ?? ''">
                  {{ event.timestamp === null ? '（无法解析）' : formatDateTime(event.timestamp, displayTimeZone) }}
                </dd>
                <dt>接收</dt>
                <dd :title="event.observedAt">{{ formatDateTime(event.observedAt, displayTimeZone) }}</dd>
                <dt>类型</dt>
                <dd>{{ event.kind }} / {{ event.parseStatus }}</dd>
                <dt>来源</dt>
                <dd>{{ selectedSource }}</dd>
                <dt>版本</dt>
                <dd>{{ event.details?.version ?? '—' }}</dd>
                <dt>解析</dt>
                <dd>{{ event.parseStatus }}</dd>
              </dl>
              <p v-if="event.details?.note" class="detail__note">说明：{{ event.details.note }}</p>
              <pre class="detail__text">{{ event.text === '' ? '（无可见文本）' : event.text }}</pre>
            </div>
          </li>
        </template>

        <li v-if="filtered.length === 0" class="empty">
          {{ events.length === 0 ? '暂无日志（等待源数据）' : '没有匹配当前筛选条件的记录' }}
        </li>
      </ol>

      <button
        v-if="!follow && newBelow > 0"
        type="button"
        class="jump"
        @click="toggleFollow"
      >
        恢复跟随
        <span class="jump__count">{{ newBelow }}</span>
      </button>
    </main>
  </div>
</template>
