import { createRouter, createWebHistory } from 'vue-router'
import { HomeViewAsync } from '@/router/viewRegistry'
import { useUserStore } from '@/store/userStore'
import { setTitle } from '@/utils/title'

const router = createRouter({
  history: createWebHistory(import.meta.env?.BASE_URL ?? '/'),
  routes: [    {
      path: '/',
      name: 'Default',
      component: () => import('@/layouts/DefaultLayout.vue'),
      children: [
        {
          path: '',
          name: 'Home',
          // 与 DefaultLayout 共用同一组件对象，保证 KeepAlive 缓存命中（详情弹窗背景衬底）
          component: HomeViewAsync,
        },
        {
          path: 'course',
          name: 'Course',
          component: () => import('@/views/CourseView.vue'),
        },
        {
          path: 'save',
          name: 'Save',
          component: () => import('@/views/SaveView.vue'),
        },
        {
          path: 'history',
          name: 'History',
          component: () => import('@/views/HistoryView.vue'),
        },
        {
          path: 'rating',
          name: 'Rating',
          component: () => import('@/views/RatingView.vue'),
        },
        {
          path: 'rating/category/new',
          name: 'RatingCategoryNew',
          component: () => import('@/views/RatingCategoryCreateView.vue'),
        },
        {
          path: 'rating/post',
          name: 'RatingPost',
          component: () => import('@/views/RatingPostCreateView.vue'),
        },
        {
          path: 'rating/:id',
          name: 'RatingDetail',
          component: () => import('@/views/RatingDetailView.vue'),
          props: true,
        },
        {
          path: 'partition/打分',
          redirect: '/rating',
        },
        {
          path: 'resume',
          name: 'Resume',
          component: () => import('@/views/ResumeView.vue'),
        },
        {
          path: 'resume/my',
          name: 'ResumeMy',
          component: () => import('@/views/ResumeView.vue'),
        },
        {
          path: 'resume/upload',
          name: 'ResumeUpload',
          component: () => import('@/views/ResumeUploadView.vue'),
        },
        {
          path: 'resume/:id',
          name: 'ResumeDetail',
          component: () => import('@/views/ResumeDetailView.vue'),
          props: true,
        },
        {
          path: 'search',
          name: 'Search',
          component: () => import('@/views/SearchView.vue'),
          // 移动端沉浸：页面自带搜索头，隐藏全局顶栏（PC 不受影响）
          meta: { immersive: true },
        },
        {
          path: 'rag-preview',
          redirect: to => ({
            name: 'Search',
            query: {
              sinfo: typeof to.query.q === 'string' ? to.query.q : '',
              smart: '1',
            },
          }),
        },
        {
          path: 'partitions',
          name: 'Partitions',
          component: () => import('@/views/PartitionListView.vue'),
        },
        {
          path: 'post',
          name: 'Post',
          meta: { layoutFill: true },
          component: () => import('@/views/PostView.vue'),
        },
        {
          path: 'partition/:name',
          name: 'Partition',
          component: () => import('@/views/PartitionView.vue'),
          props: true,
        },
        {
          path: 'postdetail/:id',
          name: 'Postdetail',
          // 移动端沉浸页：隐藏全局顶栏/底栏，详情自带头部与底部操作条
          meta: { immersive: true },
          component: () => import('@/views/PostDetailView.vue'),
          props: true,
        },
        {
          path: 'messages',
          name: 'Messages',
          meta: { layoutFill: true },
          component: () => import('@/views/MessagesView.vue'),
        },
        {
          path: 'notice',
          name: 'Notice',
          redirect: to => ({
            path: '/messages',
            query: { tab: 'notice', ...to.query },
          }),
        },
        {
          path: 'heat',
          name: 'Heat',
          component: () => import('@/views/HeatView.vue'),
        },
        {
          path: 'vote',
          name: 'Vote',
          component: () => import('@/views/VoteView.vue'),
        },
        {
          path: 'ranking',
          name: 'Ranking',
          component: () => import('@/views/RankingView.vue'),
        },
        {
          path: 'feedback',
          name: 'Feedback',
          component: () => import('@/views/FeedbackView.vue'),
        },
        {
          path: 'options',
          name: 'Options',
          component: () => import('@/views/OptionsView.vue'),
        },
        {
          path: 'user/:id',
          name: 'UserProfile',
          component: () => import('@/views/UserProfileView.vue'),
        },
        {
          path: 'chat',
          name: 'Chat',
          redirect: to => ({
            path: '/messages',
            query: { tab: 'chat', ...to.query },
          }),
        },
        {
          path: 'music',
          name: 'Music',
          component: () => import('@/views/MusicView.vue'),
        },
        {
          path: 'video',
          name: 'Video',
          meta: { public: true },
          component: () => import('@/views/VideoView.vue'),
        },
        {
          path: 'video/:videoID',
          name: 'VideoDetail',
          meta: { public: true },
          component: () => import('@/views/VideoDetailView.vue'),
          props: true,
        },
        {
          path: 'smart-xiaoqiu',
          name: 'SmartXiaoQiu',
          // 移动端沉浸：页面自带顶栏（头像、状态、动作），全局顶栏再叠一条
          // 属双层导航；PC 端不受影响（isImmersive 仅移动端成立）
          meta: { layoutFill: true, immersive: true },
          component: () => import('@/views/SmartXiaoQiuView.vue'),
        },
        {
          path: 'shop',
          name: 'ShopLayout',
          component: () => import('@/layouts/ShopLayout.vue'),
          children: [
            {
              path: '',
              name: 'Shop',
              component: () => import('@/views/ShopView.vue'),
            },
            {
              path: 'myproducts',
              name: 'MyProducts',
              component: () => import('@/views/ShopView.vue'),
            },
            {
              path: 'productdetail/:ProductID',
              name: 'Productdetail',
              component: () => import('@/views/ProductView.vue'),
              props: true,
            },
            {
              path: 'sale',
              name: 'Sale',
              component: () => import('@/views/SaleView.vue'),
            },
          ],
        },
        {
          path: 'workbench',
          name: 'Workbench',
          component: () => import('@/views/WorkbenchView.vue'),
        },

      ],
    },
    {
      path: '/auth/',
      name: 'Auth',
      component: () => import('@/layouts/AuthLayout.vue'),
      children: [
        {
          path: 'login',
          name: 'Login',
          component: () => import('@/views/LoginView.vue'),
        },
        {
          path: 'register',
          name: 'Register',
          component: () => import('@/views/RegisterView.vue'),
        },
        {
          path: 'sso/result',
          name: 'SsoResult',
          component: () => import('@/views/SsoResultView.vue'),
        },
        {
          path: 'sso/bind',
          name: 'SsoBind',
          component: () => import('@/views/SsoBindView.vue'),
        },
        {
          path: 'reset',
          name: 'Reset',
          component: () => import('@/views/ResetView.vue'),
        },
      ],
    },
    {
      path: '/connect',
      name: 'Connect',
      component: () => import('@/views/ConnectView.vue'),
    },
    {
      path: '/annual2025',
      name: 'AnnualReport2025',
      component: () => import('@/views/AnnualReportView.vue'),
    },
    {
      path: '/embed/video/:videoID',
      name: 'VideoEmbed',
      meta: { public: true },
      component: () => import('@/views/VideoEmbedView.vue'),
      props: true,
    },
    {
      path: '/:catchAll(.*)',
      redirect: '/',
    },
  ],
})

// 本地样式预览（仅 dev 构建注册）：mock 数据驱动，无需登录，不进生产包
// 可选链写法兼容非 Vite 运行环境（如 tsx 单测），Vite 构建时 define 替换行为不变
if (import.meta.env?.DEV) {
  router.addRoute({
    path: '/dev/style',
    name: 'DevStylePreview',
    meta: { public: true },
    component: () => import('@/views/dev/StylePreview.vue'),
  })
  router.addRoute({
    path: '/dev/detail/:id',
    name: 'DevDetailOverlay',
    meta: { public: true },
    component: () => import('@/views/dev/DevDetailOverlay.vue'),
    props: true,
  })
}

const { isLogin, refreshToken } = useUserStore()

router.beforeEach((to, from, next) => {
  if (to.path.startsWith('/auth')) {
    next()
    setTitle(to.name as string)
    return
  }
  if (to.meta.public) {
    next()
    setTitle(to.name as string)
    return
  }

  // 2025年度报告时间检测
  if (to.path === '/annual2025') {
    const now = new Date().getTime()
    const start = new Date('2026-01-20T00:00:00').getTime()
    const end = new Date('2026-02-27T23:59:59').getTime()

    if (now < start || now > end) {
      alert('不在活动时间内')
      next('/')
      return
    }
  }

  if (!isLogin.value) {
    if (refreshToken.value) {
      next()
      setTitle(to.name as string)
      return
    }

    let redirect = `redirect=${to.path}`
    const query = to.query
    for (const key in query) {
      const value = query[key]
      redirect = `${redirect}&${key}=${value}`
    }
    next(`/auth/login?${redirect}`)
    return
  }
  next()
  setTitle(to.name as string)
})

export default router
