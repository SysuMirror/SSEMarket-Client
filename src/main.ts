import { createApp } from 'vue'

import App from './App.vue'
import { applyColorMode } from './composables/useColorMode'
import { initSkin } from './composables/useSkin'
import { vScrollFade } from './directives/scrollFade'
import router from './router'
import { useFeatureFlagStore } from './store/featureFlagStore'
import { clearStaleNewSSEServiceWorker } from './utils/clearStaleServiceWorker'
import './icons'
import './assets/main.css'
import './assets/xq-overlay.css'
import './assets/mode.css'
import './assets/skin-base.css'
import './assets/skin-programmers-day-2026.css'
import './assets/comment-ui.scss'
import './assets/common-ui.scss'
import './assets/post-feed.scss'
import './assets/rating-hupu.scss'
import './assets/shop-zone.scss'
import 'virtual:uno.css'

void clearStaleNewSSEServiceWorker()

// 主题引导：同步应用本地显示模式（浅色 / 深色 / 跟随系统，含旧二态数据迁移；首帧前生效，避免闪白）
applyColorMode()

// 皮肤引导：同步应用本地缓存的主题类；网络请求等登录态就绪后由 App 触发
initSkin()

const app = createApp(App)
app.use(router)
app.directive('scroll-fade', vScrollFade)

app.mount('#app')

// 公开功能开关不阻塞首屏；失败时保持安全默认值（全部关闭）。
void useFeatureFlagStore().refresh().catch(() => {})
