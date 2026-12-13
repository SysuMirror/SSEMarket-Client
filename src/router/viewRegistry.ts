import { defineAsyncComponent } from 'vue'

/**
 * 路由组件的统一异步定义：路由表与 DefaultLayout 共用同一组件对象，
 * 保证 KeepAlive 缓存按类型命中（详情弹窗的背景衬底依赖这一点复用瀑布流实例）。
 */
export const HomeViewAsync = defineAsyncComponent(() => import('@/views/HomeView.vue'))
