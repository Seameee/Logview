<script setup lang="ts">
// 单行日志渲染。
//
// 全部内容只用 `{{ }}` 文本插值输出：日志是不可信数据，任何 v-html /
// innerHTML 都可能把日志里的标签或脚本变成可执行内容。
import { computed } from 'vue'

import {
  eventBody,
  formatClock,
  formatTime,
  kindLabel,
  parseLabel,
  sourceLabel,
} from '../lib/format'
import type { LogEvent } from '../lib/wire'

const props = defineProps<{
  event: LogEvent
  compact: boolean
  /** 列表与详情统一使用的显示时区（服务端 LOG_TIMEZONE）。 */
  timeZone: string
  /** 该行的事件详情正在下方展开。 */
  selected: boolean
}>()

const emit = defineEmits<{
  (e: 'select'): void
  (e: 'close'): void
}>()

const timeLabel = computed(() =>
  props.compact
    ? formatClock(props.event.timestamp, props.timeZone)
    : formatTime(props.event.timestamp, props.timeZone),
)
const body = computed(() => eventBody(props.event))
const source = computed(() => sourceLabel(props.event))
const note = computed(() => props.event.details?.note ?? null)
const version = computed(() => props.event.details?.version ?? null)
// 隐藏详情的行语气更弱：让「看不到内容」一眼可辨，而不是像正常日志。
const muted = computed(() => props.event.text === '' && props.event.kind !== 'connection')
// 类型标签只留给读屏软件：屏幕上它的位置已经被左边那条 2px 色条占据，
// 再画一个彩色徽章就是同一信息说两遍，而一屏 120 行时正是它把页面变成调色板。
const kindText = computed(() => kindLabel(props.event.kind))
const partial = computed(() =>
  props.event.parseStatus === 'complete' ? null : parseLabel(props.event),
)
</script>

<template>
  <li
    data-testid="log-row"
    class="row log-line"
    :class="{ 'is-selected': selected }"
    @click="emit('select')"
  >
    <span class="row__time" :title="event.timestamp ?? '无时间戳'">{{ timeLabel }}</span>

    <span class="row__kind" :data-kind="event.kind" :aria-label="kindText" role="img" />

    <span class="row__main">
      <span class="row__source" :title="`来源：${source}`">
        {{ source }}
        <span v-if="partial !== null" class="row__partial" :title="`解析完整度：${partial}`">
          {{ partial }}
        </span>
      </span>

      <span class="row__body" :class="{ 'is-muted': muted }">{{ body }}</span>
    </span>

    <!-- 关闭按钮和版本号共用最后一格：行展开时，「怎么关掉」比「哪个客户端」更急。 -->
    <button
      v-if="selected"
      type="button"
      class="row__close"
      aria-label="关闭事件详情"
      @click.stop="emit('close')"
    >
      关闭<span class="row__key">Esc</span>
    </button>
    <span v-else-if="version !== null" class="row__version" title="客户端版本（已按隐私策略投影）">
      {{ version }}
    </span>
    <span v-else class="row__version" />

    <span v-if="note !== null && note !== '' && note !== body" class="row__note">{{ note }}</span>
  </li>
</template>
