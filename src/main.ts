import { createApp } from 'vue'

import App from './App.vue'
import { applyColorMode } from './composables/useColorMode'
import { vScrollFade } from './directives/scrollFade'
import router from './router'
import { clearStaleNewSSEServiceWorker } from './utils/clearStaleServiceWorker'
import './assets/main.css'
import './assets/xq-overlay.css'
import './assets/mode.css'
import './assets/comment-ui.scss'
import './assets/common-ui.scss'
import './assets/post-feed.scss'
import './assets/rating-hupu.scss'
import './assets/shop-zone.scss'
import 'virtual:uno.css'

void clearStaleNewSSEServiceWorker()

// 主题引导：同步应用本地显示模式（浅色 / 深色 / 跟随系统，含旧二态数据迁移；首帧前生效，避免闪白）
applyColorMode()

const app = createApp(App)
app.use(router)
app.directive('scroll-fade', vScrollFade)

app.mount('#app')
