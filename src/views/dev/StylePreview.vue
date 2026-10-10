<script setup lang="ts">
/** 本地样式预览（仅 dev 路由 /dev/style 注册）：mock 数据驱动瀑布流与新框架，无需登录 */
import type { Post } from '@/types/post'
import type { Ref } from 'vue'
import { Icon } from '@iconify/vue'
import { computed, onMounted, onUnmounted, provide, ref } from 'vue'
import PcSidebar from '@/components/PcSidebar.vue'
import PcTopBar from '@/components/PcTopBar.vue'
import PostList from '@/components/PostList.vue'
import { setColorMode } from '@/composables/useColorMode'

// 预览页标记：屏蔽全局提示浮层（未登录时 App 层会话恢复会触发 401 提示，污染预览）
onMounted(() => document.body.classList.add('dev-preview'))
onUnmounted(() => document.body.classList.remove('dev-preview'))

// 与 DefaultLayout 同名的 isPC provide：让预览里的卡片点击走 PC 弹层详情
const isPC = ref(window.innerWidth > 768) as Ref<boolean>
function onResize() {
  isPC.value = window.innerWidth > 768
}
onMounted(() => window.addEventListener('resize', onResize))
onUnmounted(() => window.removeEventListener('resize', onResize))
provide('isPC', isPC)

function svgUri(svg: string) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

function cover(label: string, bg: string, ratio = 1.33): string {
  const w = 450
  const h = Math.round(w * ratio)
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${bg}"/><circle cx="${w * 0.82}" cy="${h * 0.2}" r="${h * 0.16}" fill="rgba(255,255,255,0.14)"/><circle cx="${w * 0.15}" cy="${h * 0.78}" r="${h * 0.22}" fill="rgba(255,255,255,0.1)"/><text x="50%" y="52%" font-size="30" font-weight="600" fill="rgba(255,255,255,0.95)" text-anchor="middle" font-family="PingFang SC, Microsoft YaHei, sans-serif">${label}</text></svg>`)
}

function avatar(color: string, initial: string): string {
  return svgUri(`<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80"><rect width="100%" height="100%" fill="${color}"/><text x="50%" y="58%" font-size="34" font-weight="700" fill="#fff" text-anchor="middle" dominant-baseline="middle" font-family="PingFang SC, sans-serif">${initial}</text></svg>`)
}

const people = [
  { name: ' passing-by ', color: '#1d7bfa' },
  { name: ' Qiuzi ', color: '#ff8a3d' },
  { name: ' Nanxiang ', color: '#8b5cf6' },
  { name: ' Yuanbao ', color: '#10b981' },
  { name: ' Muyu ', color: '#f43f5e' },
]

function person(i: number) {
  const p = people[i % people.length]
  return {
    name: p.name.trim(),
    avatar: avatar(p.color, p.name.trim().slice(0, 1)),
  }
}

interface MockSpec {
  title: string
  label?: string
  bg?: string
  ratio?: number
  like: number
  comment: number
  browse: number
  photos?: number
  hot?: string
  pinned?: boolean
  liked?: boolean
  plain?: boolean
}

const specs: MockSpec[] = [
  { title: 'Final review guide for the study room: securing a seat on the first floor during finals week actually has techniques', label: 'Study Room Guide', bg: '#1d7bfa', like: 328, comment: 45, browse: 2100, photos: 3 },
  { title: 'Tried the new window on the second floor of the cafeteria, the tomato beef brisket is amazing', label: 'Cafeteria Review', bg: '#ff8a3d', like: 156, comment: 30, browse: 1300, photos: 1, hot: 'Which window exactly? I want to try it tomorrow' },
  { title: 'Thesis proposal advisor selection experience summary (with timeline)', like: 89, comment: 12, browse: 900, plain: true },
  { title: 'White noise playlist recommended while coding', label: 'Coding Playlist', bg: '#8b5cf6', like: 77, comment: 9, browse: 600, photos: 1, liked: true },
  { title: 'Some thoughts on a failed graduate school entrance exam, hope they help younger students', like: 512, comment: 88, browse: 5400, photos: 2, hot: 'Saved it, I will also take the exam next year' },
  { title: 'Gym leg day routine record, week 6', label: 'Gym Log', bg: '#10b981', like: 64, comment: 7, browse: 400, photos: 1 },
  { title: 'Off-campus rental pitfall avoidance guide: check these things before signing a contract', label: 'Rental Pitfalls', bg: '#f43f5e', like: 233, comment: 41, browse: 3200, photos: 4 },
  { title: 'Water dispenser on the third floor of building B is out of service again. Related departments please take note', like: 12, comment: 6, browse: 150, plain: true, pinned: true },
  { title: 'Autumn cycling route on the university road, all the way to the riverside for sunset', label: 'Cycling Route', bg: '#0ea5e9', like: 190, comment: 22, browse: 1800, photos: 6 },
  { title: 'Recommended example projects for software engineering course projects, solidify your resume before autumn recruitment', like: 401, comment: 57, browse: 4800, photos: 2, hot: 'Already bookmarked, thanks boss' },
  { title: 'These two books I read during my gap year completely changed how I manage my time', label: 'Book List', bg: '#f59e0b', like: 98, comment: 11, browse: 700, photos: 1 },
  { title: 'Drifting仙 uploads in the early morning', like: 7, comment: 3, browse: 80, plain: true },
  { title: 'Library 4th floor window seat power strip distribution map (personally tested)', label: 'Power Outlet Map', bg: '#6366f1', like: 275, comment: 33, browse: 2600, photos: 1 },
  { title: 'Found a cat, all white with yellow tail tip, near the east gate dunk tank', like: 44, comment: 18, browse: 500, plain: true },
  { title: 'Second-hand graphics card trade guide, avoid price-cutting scams', label: 'Second-hand Trade', bg: '#14b8a6', like: 121, comment: 25, browse: 1500, photos: 2 },
  { title: 'Class schedule made into a wallpaper, every class check-in looks great', label: 'Class Schedule Wallpaper', bg: '#ec4899', like: 208, comment: 19, browse: 1700, photos: 3 },
  { title: 'Looking for teammates to fill the last spot in the hackathon, PM and design both available', like: 33, comment: 14, browse: 300, plain: true },
  { title: 'Compact car driving test subject 2 tips, coach stands will also praise you', label: 'Driving Test Tips', bg: '#84cc16', like: 87, comment: 10, browse: 800, photos: 1, hot: 'My parking into the garage is hopeless' },
]

const posts = computed<Post[]>(() => specs.map((s, i) => {
  const p = person(i)
  const wantsCover = !s.plain && (s.photos ?? 0) > 0
  // 封面占位文字：取前两个词，CJK 无空格时取前 6 字，避免 SVG 文字超宽
  const raw = s.label ?? s.title
  const words = raw.split(' ').filter(Boolean)
  const shortLabel = words.length > 1 ? words.slice(0, 2).join(' ') : raw.slice(0, 6)
  const photoUris = wantsCover
    ? Array.from({ length: s.photos ?? 1 }, (_, k) => cover(`${shortLabel}${k > 0 ? ` ${k + 1}` : ''}`, s.bg ?? '#1d7bfa', s.ratio))
    : []
  return {
    PostID: i + 1,
    UserID: i + 1,
    UserName: p.name,
    UserScore: 60 + i * 7,
    UserTelephone: '',
    UserAvatar: p.avatar,
    UserIdentity: '',
    Title: s.title,
    Content: s.plain ? '这是一条纯文字帖子的预览。瀑布流中它会以带边框的文字卡呈现，多行摘要的节奏与封面卡保持一致，避免突兀。' : photoUris.map(u => `![](${u})`).join('\n'),
    Like: s.like,
    Comment: s.comment,
    Browse: s.browse,
    Heat: s.like * 3,
    PostTime: new Date(Date.now() - i * 3600_000 * 5).toISOString(),
    IsSaved: i % 5 === 0,
    IsLiked: !!s.liked,
    IsPinned: s.pinned,
    Photos: photoUris.length ? photoUris.join('|') : '',
    Tag: '',
    HotComment: s.hot
      ? { id: i, userID: 99, userName: '热心同学', content: s.hot, likeNum: 12 + i, createdAt: new Date().toISOString() }
      : undefined,
  } satisfies Post
}))

const dark = ref(document.body.classList.contains('dark-mode'))
function toggleDark() {
  dark.value = !dark.value
  setColorMode(dark.value ? 'dark' : 'light')
}
</script>

<template>
  <div class="preview">
    <div class="preview__topbar">
      <PcTopBar :unread-chat-num="2" :unread-notice-num="5" />
    </div>
    <PcSidebar class="preview__sidebar" :unread-chat-num="2" :unread-notice-num="5" />

    <main class="preview__main">
      <header class="preview__toolbar">
        <h1 class="preview__title">发现</h1>
        <div class="preview__sort">
          <button type="button" class="preview__chip preview__chip--active">最新</button>
          <button type="button" class="preview__chip">最热</button>
          <button type="button" class="preview__chip">讨论</button>
        </div>
        <button type="button" class="preview__dark" @click="toggleDark">
          <Icon :icon="dark ? 'material-symbols:light-mode' : 'material-symbols:dark-mode'" width="20" height="20" aria-hidden="true" />
        </button>
      </header>

      <PostList :posts="posts" :has-more="false" />
    </main>
  </div>
</template>

<style lang="scss">
/* dev 预览页屏蔽全局提示浮层（非 scoped：目标在组件树之外） */
body.dev-preview .snackbar-container {
  display: none;
}
</style>

<style scoped lang="scss">
.preview {
  min-height: 100vh;
  background: var(--color-bg);
}

.preview__topbar {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 2100;
  background: var(--color-nav-bg);
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--color-border);
}

.preview__main {
  margin-left: 240px;
  padding: calc(var(--layout-header-h) + 12px) 20px 48px;
  max-width: 1480px;
  box-sizing: border-box;
}

.preview__toolbar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 2px 10px;
}

.preview__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.preview__sort {
  display: flex;
  align-items: center;
  gap: 6px;
  flex: 1;
}

.preview__chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  margin: 0;
  padding: 6px 15px;
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  color: var(--color-text-secondary);
  background: transparent;
  border-radius: var(--radius-full);
  cursor: pointer;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &--active {
    color: var(--color-text);
    background: var(--color-tag-bg);
    font-weight: 700;
  }
}

.preview__dark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  margin: 0;
  padding: 0;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

@media screen and (max-width: 768px) {
  .preview__sidebar {
    display: none;
  }

  .preview__main {
    margin-left: 0;
    padding: calc(var(--layout-header-h) + 8px) 12px 32px;
  }
}
</style>
