import { createRouter, createWebHistory } from 'vue-router'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'
import { isAdminPath, isBootstrapAdminEmail } from '@/utils/adminAccess'
import { installRouteScrollMemory } from '@/utils/routeScroll'
import { setTitle } from '@/utils/title'

const router = createRouter({
  history: createWebHistory((import.meta.env?.VITE_ROUTER_BASE as string | undefined) ?? import.meta.env?.BASE_URL ?? '/'),
  routes: [
    {
      path: '/',
      name: 'Default',
      component: () => import('@/layouts/ExperienceLayout.vue'),
      children: [
        {
          path: '',
          name: 'Home',
          component: () => import('@/layouts/ExperienceHomeView.vue'),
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
          path: 'novel',
          name: 'Novel',
          component: () => import('@/views/NovelView.vue'),
        },
        {
          path: 'novel/book/:id',
          name: 'NovelBook',
          component: () => import('@/views/NovelBookView.vue'),
          props: true,
        },
        {
          path: 'novel/read/:chapterID',
          name: 'NovelReader',
          component: () => import('@/views/NovelReaderView.vue'),
          props: true,
        },
        {
          path: 'novel/write',
          name: 'NovelWrite',
          component: () => import('@/views/NovelWriteView.vue'),
        },
        {
          path: 'novel/points',
          name: 'NovelPoints',
          component: () => import('@/views/NovelPointsView.vue'),
        },
        {
          path: 'partition/小说',
          redirect: '/novel',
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
          path: 'coin',
          name: 'Coin',
          component: () => import('@/views/CoinView.vue'),
        },
        {
          path: 'ranking',
          name: 'Ranking',
          component: () => import('@/views/RankingView.vue'),
        },
        {
          path: 'vote',
          name: 'Vote',
          component: () => import('@/views/VoteView.vue'),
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
      path: '/smart-xiaoqiu',
      name: 'SmartXiaoQiu',
      meta: { title: '小秋', layoutFill: true },
      component: () => import('@/views/XiaoqiuExperienceView.vue'),
    },
    {
      path: '/admin/login',
      name: 'AdminLogin',
      meta: { title: '管理台登录', adminPublic: true },
      component: () => import('@/views/admin/AdminLoginView.vue'),
    },
    {
      path: '/admin',
      name: 'Admin',
      component: () => import('@/layouts/AdminLayout.vue'),
      redirect: '/admin/overview',
      children: [
        {
          path: 'overview',
          name: 'AdminOverview',
          meta: { title: '运营概览' },
          component: () => import('@/views/admin/AdminOverviewView.vue'),
        },
        {
          path: 'features',
          name: 'AdminFeatures',
          meta: { title: '功能开关' },
          component: () => import('@/views/admin/AdminFeaturesView.vue'),
        },
        {
          path: 'experiences',
          name: 'AdminExperiences',
          meta: { title: '新前端体验' },
          component: () => import('@/views/admin/AdminExperiencesView.vue'),
        },
        {
          path: 'users',
          name: 'AdminUsers',
          meta: { title: '用户管理' },
          component: () => import('@/views/admin/AdminUsersView.vue'),
        },
        {
          path: 'posts',
          name: 'AdminPosts',
          meta: { title: '帖子管理' },
          component: () => import('@/views/admin/AdminPostsView.vue'),
        },
        {
          path: 'moderation',
          name: 'AdminModeration',
          meta: { title: '举报与反馈' },
          component: () => import('@/views/admin/AdminModerationView.vue'),
        },
        {
          path: 'admins',
          name: 'AdminAdmins',
          meta: { title: '管理员' },
          component: () => import('@/views/admin/AdminAdminsView.vue'),
        },
        {
          path: 'keys',
          name: 'AdminKeys',
          meta: { title: '邀请码' },
          component: () => import('@/views/admin/AdminKeysView.vue'),
        },
        {
          path: 'voice',
          name: 'AdminVoice',
          meta: { title: 'Voice Studio' },
          component: () => import('@/views/admin/AdminVoiceView.vue'),
        },
        {
          path: 'xiaoqiu',
          name: 'AdminXiaoqiu',
          meta: { title: '小秋模型' },
          component: () => import('@/views/admin/AdminXiaoqiuView.vue'),
        },
        {
          path: 'audit-logs',
          name: 'AdminAuditLogs',
          meta: { title: '操作日志' },
          component: () => import('@/views/admin/AdminAuditLogsView.vue'),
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

// 本地样式预览（仅 dev 构建注册）：mock 数据驱动，无需登录，不进生产包。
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

const { isLogin, refreshToken, setToken, setRefreshToken } = useUserStore()

installRouteScrollMemory(router)

router.beforeEach(async (to, from, next) => {
  if (isAdminPath(to.path)) {
    setTitle((to.meta.title as string | undefined) || (to.name as string | undefined) || '管理台')
    if (to.path === '/admin/login') {
      next()
      return
    }

    const { useAdminAuthStore } = await import('@/store/adminAuthStore')
    const adminStore = useAdminAuthStore()
    if (!adminStore.token.value) {
      const { isLogin, userInfo } = useUserStore()
      if (isLogin.value && isBootstrapAdminEmail(userInfo.email)) {
        try {
          const { exchangeAdminSession } = await import('@/api/admin')
          const session = await exchangeAdminSession()
          adminStore.setSession(session.token, session.admin)
        }
        catch {
          // 换取失败时仍走独立管理台登录页，避免阻塞普通用户。
        }
      }
    }
    if (!adminStore.token.value) {
      next({ path: '/admin/login', query: { redirect: to.fullPath } })
      return
    }
    try {
      const { getAdminInfo } = await import('@/api/admin')
      const info = await getAdminInfo()
      adminStore.setAdmin(info.admin)
    }
    catch (error) {
      const status = error && typeof error === 'object' && 'status' in error
        ? Number((error as { status?: unknown }).status)
        : 0
      const code = error && typeof error === 'object' && 'code' in error
        ? Number((error as { code?: unknown }).code)
        : 0
      if (status === 401 || code === 401 || !adminStore.token.value) {
        adminStore.clearSession()
        next({ path: '/admin/login', query: { redirect: to.fullPath } })
        return
      }
    }
    next()
    return
  }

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

  if (to.path === '/annual2025') {
    const now = new Date().getTime()
    const start = new Date('2026-01-20T00:00:00').getTime()
    const end = new Date('2026-02-27T23:59:59').getTime()
    if (now < start || now > end) {
      showMsg('不在活动时间内', 'warning')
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

    try {
      const { ssoTry } = await import('@/api/sso/sso')
      const sso = await Promise.race([
        ssoTry(),
        new Promise<null>(resolve => setTimeout(() => resolve(null), 1500)),
      ])
      if (sso?.state === 'ok') {
        setToken(sso.token)
        setRefreshToken(sso.refresh_token)
        next()
        setTitle(to.name as string)
        return
      }
    }
    catch {
      // 探测失败按未登录处理
    }

    let redirect = `redirect=${to.path}`
    for (const key in to.query)
      redirect = `${redirect}&${key}=${to.query[key]}`
    next(`/auth/login?${redirect}`)
    return
  }
  next()
  setTitle(to.name as string)
})

export default router
