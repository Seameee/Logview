<script setup lang="ts">
// 主题三态：浅色 / 深色 / 跟随系统。
//
// 用分段控件而不是一个循环按钮：循环按钮看不出「现在是哪一档」，尤其「跟随
// 系统」在系统切换前后图标完全一样，用户无从判断当前是不是自动。
import type { ThemeMode } from '../lib/theme'

defineProps<{ mode: ThemeMode }>()

const emit = defineEmits<{ (e: 'change', mode: ThemeMode): void }>()

const options: { value: ThemeMode; label: string }[] = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'system', label: '跟随系统' },
]
</script>

<template>
  <div class="seg" role="group" aria-label="主题">
    <button
      v-for="opt in options"
      :key="opt.value"
      type="button"
      :title="opt.label"
      :aria-pressed="mode === opt.value"
      :aria-label="opt.label"
      @click="emit('change', opt.value)"
    >
      <!-- 三个图标手写而不是引图标库：项目没有图标依赖，为三个形状加一个包不值得。 -->
      <svg v-if="opt.value === 'light'" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        <circle cx="8" cy="8" r="3.2" fill="currentColor" />
        <g stroke="currentColor" stroke-width="1.3" stroke-linecap="round">
          <path d="M8 1.2v1.6M8 13.2v1.6M1.2 8h1.6M13.2 8h1.6" />
          <path d="M3.2 3.2l1.1 1.1M11.7 11.7l1.1 1.1M12.8 3.2l-1.1 1.1M4.3 11.7l-1.1 1.1" />
        </g>
      </svg>
      <svg v-else-if="opt.value === 'dark'" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        <path d="M13.5 9.8A6 6 0 1 1 6.2 2.5a4.8 4.8 0 0 0 7.3 7.3Z" fill="currentColor" />
      </svg>
      <svg v-else viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        <rect x="1.8" y="2.8" width="12.4" height="8.4" rx="1.4" fill="none" stroke="currentColor" stroke-width="1.3" />
        <path d="M5.6 14h4.8" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" />
      </svg>
      <span class="seg__label">{{ opt.label }}</span>
    </button>
  </div>
</template>

<style scoped>
.seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  height: 30px;
  padding: 2px;
  border-radius: var(--radius-field);
  border: 1px solid var(--hairline);
  background: color-mix(in oklab, var(--color-base-200) 70%, transparent);
}

.seg button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 24px;
  padding: 0 9px;
  border: 0;
  border-radius: var(--radius-field);
  background: transparent;
  color: var(--faint);
  font: inherit;
  font-size: 11.5px;
  cursor: pointer;
  transition: background-color 160ms var(--ease-soft), color 160ms var(--ease-soft);
}

.seg button:hover {
  color: var(--muted);
}

.seg button[aria-pressed='true'] {
  background: color-mix(in oklab, var(--color-base-100) 82%, transparent);
  color: var(--color-base-content);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.28);
}

.seg button:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}

.seg svg {
  flex: 0 0 auto;
}

/* 窄屏只留图标：文字会把整组推到第二行，而图标本身已经能读懂；
   完整名称留在 title / aria-label 上。 */
@media (max-width: 640px) {
  .seg__label {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  .seg button {
    padding: 0 8px;
  }
}
</style>
