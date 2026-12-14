/// <reference types="vite/client" />

// 这里**只**为纯 tsc / IDE 的 tsserver 提供兜底解析。
// vue-tsc 会用自己的 SFC 解析覆盖它，所以真实的 props/emits 类型检查不受影响
// （下面有一步验证：故意传错 prop 时 vue-tsc 必须报错）。
declare module '*.vue' {
  import type { DefineComponent } from 'vue'

  const component: DefineComponent<Record<string, unknown>, Record<string, unknown>, unknown>
  export default component
}
