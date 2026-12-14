import { createApp } from 'vue'

import App from './App.vue'
import './style.css'
import { applyTheme, loadThemeMode } from './lib/theme'

// 首帧主题在这里定下来。
//
// 模块脚本在首次有意义绘制之前执行（此时 #app 还是空的），所以这行足以避免
// 浅色系统先看到一帧深色底。CSP 是 `script-src 'self'`，不能在 index.html 里
// 写内联脚本，因此这是能拿到的最早时机。
applyTheme(loadThemeMode())

createApp(App).mount('#app')
