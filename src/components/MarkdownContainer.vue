<script setup lang="ts">
import mk from '@vscode/markdown-it-katex'
import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'
import Prism from 'prismjs'
import { computed, createApp, nextTick, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getMusicList } from '@/api/music/getMusicList'
import { getVideo } from '@/api/video/getVideos'
import { showMsg } from '@/components/MessageBox'
import VideoPlayer from '@/components/video/VideoPlayer.vue'
import { primeMentionCache, useMentionResolve } from '@/composables/useMentionResolve'
import { musicCoverOrDefault, useMusicStore } from '@/store/musicStore'
import { injectMentionsInRenderedHTML } from '@/utils/mention'
import 'prismjs/plugins/autoloader/prism-autoloader'
import 'github-markdown-css'
import 'prismjs/themes/prism-tomorrow.css'

const { markdownContent, openLinksInNewTab = false, variant = 'default', extraMentionUsers = [], groupImages = false } = defineProps<{
  markdownContent: string
  /** 聊天等场景：站内链接在新标签打开，避免 SPA 跳转中断进行中的 SSE */
  openLinksInNewTab?: boolean
  /** chat：紧凑排版、去首行缩进、清理空段落（对话气泡） */
  variant?: 'default' | 'chat'
  /** 已知昵称→用户 ID，用于评论作者等，避免等待接口解析 */
  extraMentionUsers?: Array<{ name: string, userID: number }>
  /** 正文详情：连续整段图片聚合为横向图集（snap 滑动 + 计数胶囊），压缩多图长图流 */
  groupImages?: boolean
}>()

const content = useTemplateRef<HTMLDivElement>('content')
const router = useRouter()
const { playById } = useMusicStore()
const mentionMap = useMentionResolve(computed(() => markdownContent))
const mentionMapVersion = ref(0)
watch(mentionMap, () => {
  mentionMapVersion.value += 1
}, { deep: true })

watch(
  () => extraMentionUsers,
  (users) => {
    for (const u of users ?? []) {
      if (u.name && u.userID > 0)
        primeMentionCache(u.name, u.userID)
    }
    mentionMapVersion.value += 1
  },
  { immediate: true, deep: true },
)

const effectiveMentionMap = computed(() => {
  const map = { ...mentionMap.value }
  for (const u of extraMentionUsers ?? []) {
    if (u.name && u.userID > 0)
      map[u.name] = u.userID
  }
  return map
})

Prism.plugins.autoloader.languages_path = 'https://cdnjs.cloudflare.com/ajax/libs/prism/1.29.0/components/'

const md: MarkdownIt = new MarkdownIt({
  html: true,
  breaks: true,
  linkify: true,
  typographer: true,
  xhtmlOut: true,
  langPrefix: 'language-',
}).use(mk, {
  throwOnError: false,
  errorColor: '#cc0000',
  strict: false,
  macros: {},
  // 块级公式的显示模式
  displayMode: true,
  // 行内公式的显示模式
  inlineMode: false,
  // 禁用错误处理
  trust: true,
})

const defaultLinkOpen = md.renderer.rules.link_open ?? ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))

md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
  if (env?.openLinksInNewTab) {
    const tIdx = tokens[idx].attrIndex('target')
    if (tIdx < 0)
      tokens[idx].attrPush(['target', '_blank'])
    else
      tokens[idx].attrs![tIdx][1] = '_blank'
    const rIdx = tokens[idx].attrIndex('rel')
    if (rIdx < 0)
      tokens[idx].attrPush(['rel', 'noopener noreferrer'])
  }
  return defaultLinkOpen(tokens, idx, options, env, self)
}

md.renderer.rules.fence = (tokens, idx) => {
  const token = tokens[idx]
  const lang = token.info ? md.utils.escapeHtml(token.info.trim().split(/\s+/g)[0]) : ''
  const langClass = lang ? ` class="language-${lang}"` : ''
  const code = md.utils.escapeHtml(token.content)
  return (
    `<div class="md-code-block">`
    + `<button type="button" class="md-code-block__copy" aria-label="复制代码" title="复制代码">`
    + `<svg class="md-code-block__copy-icon" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false" fill="currentColor">`
    + `<path d="M0 6.75C0 5.784.784 5 1.75 5h1.5a.75.75 0 0 1 0 1.5h-1.5a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-1.5a.75.75 0 0 1 1.5 0v1.5A1.75 1.75 0 0 1 9.25 14h-7.5A1.75 1.75 0 0 1 0 12.25v-5.5z"/>`
    + `<path d="M5 1.75C5 .784 5.784 0 6.75 0h7.5C15.216 0 16 .784 16 1.75v7.5A1.75 1.75 0 0 1 14.25 10h-7.5A1.75 1.75 0 0 1 5 8.25v-7.5zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h7.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25h-7.5z"/>`
    + `</svg><span class="md-code-block__copy-text">复制</span></button>`
    + `<pre><code${langClass}>${code}</code></pre></div>`
  )
}

md.renderer.rules.image = (tokens, idx) => {
  const token = tokens[idx]
  const srcIndex = token.attrIndex('src')
  const altIndex = token.attrIndex('alt')
  const titleIndex = token.attrIndex('title')
  if (srcIndex < 0)
    return ''
  if (!token.attrs)
    return ''
  const src = token.attrs[srcIndex][1]
  // 没写 alt 的图片按装饰图处理（alt=""），读屏不会念出一长串文件名
  const alt = altIndex >= 0 ? ` alt="${token.content}"` : ' alt=""'
  const title = titleIndex >= 0 ? ` title="${token.attrs[titleIndex][1]}"` : ''
  // 添加懒加载属性
  return `<img src="${src}"${alt}${title} loading="lazy" />`
}

/**
 * @description 预处理 markdown 内容，使用 encodeURI 编码图片链接中的 URL
 */
/** 聊天场景：去掉模型常见的段首全角空格/空行，避免渲染出空白段落 */
function normalizeChatMarkdown(content: string): string {
  let s = content.replace(/^\uFEFF/, '')
  s = s.replace(/^(?:[ \t\u00A0\u3000]*\r?\n)+/, '')
  s = s.replace(/^\s+/, '')
  s = s.replace(/^[\u3000\u00A0]{1,4}/, '')
  return s.trim()
}

function stripLeadingEmptyBlocks(html: string): string {
  return html.replace(/^(?:\s*<p(?:\s[^>]*)?>\s*(?:<br\s*\/?>\s*)?<\/p>\s*)+/gi, '')
}

function preprocessMarkdown(content: string): string {
  let text = content
  if (variant === 'chat')
    text = normalizeChatMarkdown(text)
  // 帖子内嵌音乐标记：独占一行的 ::music 123:: 渲染为占位卡片，水合后可点播
  text = text.replace(/(^|\n)[ \t]*::music\s+(\d+)::[ \t]*(?=\n|$)/g, (m, lead, id) => `${lead}<div class="post-music" data-music-id="${id}"></div>`)
  // 帖子内嵌视频标记：[video:123] 渲染为受控播放器占位节点
  text = text.replace(/(^|\n)[ \t]*\[video:(\d+)\][ \t]*(?=\n|$)/g, (_m, lead, id) => `${lead}<div class="post-video" data-video-id="${id}"></div>`)
  // 先用正则匹配一下
  return text.replace(/!\[([^\]]*)\]\(([^)]+)\)/g, (_, alt, urlPart) => {
    const titleIndex = urlPart.lastIndexOf(' "')
    if (titleIndex > 0) {
      return `![${alt}](${encodeURI(urlPart.slice(0, titleIndex))} "${urlPart.slice(titleIndex + 2, -1)}")`
    }
    return `![${alt}](${encodeURI(urlPart)})`
  })
}

/**
 * 连续「整段只有图片」的段落聚合为图集轨道：多图帖在移动端从长图流
 * 收拢为一屏一张横滑；单张不聚，保留图文混排的位置语义。
 * 只认纯图段落（可含空白与 br），带文字的段落不参与，避免误吞图文混排。
 */
function groupImageParagraphs(html: string): string {
  return html.replace(/(?:<p>(?:\s|&nbsp;|<br\s*\/?>|<img\b[^>]*>)+<\/p>\n?)+/g, (run) => {
    const imgs = run.match(/<img\b[^>]*>/g) ?? []
    if (imgs.length < 2)
      return run
    return `<div class="md-gallery" data-md-gallery><div class="md-gallery__track">${imgs.join('')}</div><span class="md-gallery__count" aria-hidden="true"></span></div>\n`
  })
}

/**
 * @description 安全的html，会自动去掉script和iframe之类的标签
 */
const safeHTML = computed(() => {
  if (!markdownContent) {
    return ''
  }
  // eslint-disable-next-line @typescript-eslint/no-unused-expressions
  mentionMapVersion.value

  // 预处理 markdown 内容，编码图片链接中的空格
  const processedContent = preprocessMarkdown(markdownContent)

  // 配置 DOMPurify 以允许 KaTeX 相关标签和属性
  DOMPurify.addHook('uponSanitizeElement', (node, data) => {
    if (data.tagName === 'math' || data.tagName === 'annotation') {
      return node
    }
  })

  let rendered = md.render(processedContent, { openLinksInNewTab })
  if (variant === 'chat') {
    rendered = stripLeadingEmptyBlocks(rendered)
  }
  else {
    rendered = injectMentionsInRenderedHTML(rendered, effectiveMentionMap.value)
    if (groupImages)
      rendered = groupImageParagraphs(rendered)
  }
  const finalHTML = DOMPurify.sanitize(rendered, {
    ADD_TAGS: [
      'math',
      'mrow',
      'mi',
      'mo',
      'mn',
      'annotation',
      'semantics',
      'mspace',
      'mfrac',
      'msup',
      'msub',
      'span',
      'button',
      'div',
      'svg',
      'path',
    ],
    ADD_ATTR: [
      'xmlns',
      'display',
      'class',
      'width',
      'height',
      'href',
      'target',
      'aria-hidden',
      'data-user-id',
      'data-music-id',
      'data-video-id',
      'role',
      'tabindex',
    ],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onmouseover', 'onmouseout'],
  })
  nextTick(() => {
    Prism.highlightAllUnder(content.value!)
  })

  return finalHTML
})

async function handleMarkdownClick(event: MouseEvent) {
  const target = event.target as HTMLElement

  const musicCard = target.closest('.post-music[data-music-id]') as HTMLElement | null
  if (musicCard) {
    event.preventDefault()
    event.stopPropagation()
    const id = Number(musicCard.dataset.musicId)
    if (id > 0)
      playById(id)
    return
  }

  const mentionEl = target.closest('[data-user-id].md-mention') as HTMLElement | null
  if (mentionEl) {
    event.preventDefault()
    event.stopPropagation()
    const id = Number(mentionEl.dataset.userId)
    if (id > 0)
      await router.push({ name: 'UserProfile', params: { id: String(id) } })
    return
  }

  const copyBtn = target.closest('.md-code-block__copy')
  if (!copyBtn)
    return
  event.preventDefault()
  event.stopPropagation()
  const block = copyBtn.closest('.md-code-block')
  const codeEl = block?.querySelector('code')
  const text = codeEl?.textContent?.trim()
  if (!text) {
    showMsg('没有可复制的内容')
    return
  }
  try {
    await navigator.clipboard.writeText(text)
    showMsg('代码已复制')
  }
  catch {
    showMsg('复制失败，请重试')
  }
}

/** 把 ::music id:: 占位 div 填成可播卡片（meta 批量拉一次，删除的显示已失效） */
async function hydrateMusicCards() {
  const root = content.value
  if (!root)
    return
  const cardList = root.querySelectorAll<HTMLElement>('.post-music[data-music-id]:not([data-hydrated])')
  const cards = Array.from(cardList)
  if (cards.length === 0)
    return
  const ids = [...new Set(cards.map(c => Number(c.dataset.musicId)).filter(n => Number.isInteger(n) && n > 0))]
  cards.forEach((c) => {
    c.dataset.hydrated = '1'
  })
  if (ids.length === 0)
    return
  const byId = new Map<number, Awaited<ReturnType<typeof getMusicList>>[number]>()
  try {
    for (const m of await getMusicList({ ids }))
      byId.set(m.musicID, m)
  }
  catch { /* 拉取失败保持占位样式 */ }
  for (const card of cards) {
    const music = byId.get(Number(card.dataset.musicId))
    if (!music) {
      card.classList.add('post-music--gone')
      card.innerHTML = '<span class="post-music__gone-text">音频已失效</span>'
      continue
    }
    const cover = musicCoverOrDefault(music)
    const title = md.utils.escapeHtml(music.title)
    const artist = md.utils.escapeHtml(music.artist || '未知歌手')
    card.innerHTML = `
      <img class="post-music__cover" src="${cover}" alt="" loading="lazy">
      <div class="post-music__meta">
        <div class="post-music__title">${title}</div>
        <div class="post-music__artist">${artist}</div>
      </div>
      <span class="post-music__play" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M8 5.14v14l11-7-11-7z"/></svg>
      </span>`
  }
}

async function hydrateVideoCards() {
  const nodes = Array.from(content.value?.querySelectorAll<HTMLElement>('.post-video[data-video-id]:not([data-hydrated])') ?? [])
  if (nodes.length === 0)
    return

  for (const node of nodes) {
    node.dataset.hydrated = '1'
    const id = Number(node.dataset.videoId)
    if (!Number.isInteger(id) || id <= 0)
      continue

    try {
      const video = await getVideo(id)
      createApp(VideoPlayer, { video }).mount(node)
    }
    catch {
      node.textContent = '视频不存在'
    }
  }
}

/** 图集轨道：横滑切图时计数胶囊跟随（snap 格宽即 track 视口宽） */
function hydrateGalleries() {
  const root = content.value
  if (!root)
    return
  const galleries = Array.from(root.querySelectorAll<HTMLElement>('[data-md-gallery]:not([data-hydrated])'))
  for (const gallery of galleries) {
    gallery.dataset.hydrated = '1'
    const track = gallery.querySelector<HTMLElement>('.md-gallery__track')
    const count = gallery.querySelector<HTMLElement>('.md-gallery__count')
    if (!track || !count)
      continue
    const total = track.querySelectorAll('img').length
    if (total < 2)
      continue
    const update = () => {
      const idx = Math.min(total, Math.round(track.scrollLeft / Math.max(1, track.clientWidth)) + 1)
      count.textContent = `${idx} / ${total}`
    }
    track.addEventListener('scroll', update, { passive: true })
    update()
  }
}

watch(safeHTML, () => {
  nextTick(() => {
    Prism.highlightAllUnder(content.value!)
    hydrateMusicCards()
    hydrateVideoCards()
    hydrateGalleries()
  })
}, { immediate: true })
</script>

<template>
  <div
    ref="content"
    class="markdown-body w-full"
    :class="{ 'markdown-body--chat': variant === 'chat' }"
    data-theme="light"
    @click="handleMarkdownClick"
    v-html="safeHTML"
  />
</template>

<style scoped>
:deep(.katex-html) {
  display: none;
}

.markdown-body {
  color: var(--color-text);
  /* 与卡片底色一致：勿再铺一层 page 灰底，避免正文区「加深一块」 */
  background-color: transparent;
}

.markdown-body--chat {
  background-color: transparent;
  font-size: inherit;
  line-height: inherit;
}

.markdown-body--chat :deep(p) {
  margin: 0.35em 0;
  text-indent: 0 !important;
}

.markdown-body--chat :deep(p:first-child) {
  margin-top: 0;
}

.markdown-body--chat :deep(p:last-child) {
  margin-bottom: 0;
}

.markdown-body--chat :deep(p:empty) {
  display: none;
  margin: 0;
}

/* 图集轨道（groupImages 聚合产物）：一屏一张横滑 + 右上计数胶囊。
   出血量由宿主注入（--md-gallery-bleed），缺省 0 不出血；
   用回退值而非本地定义，否则会盖掉宿主的继承值 */
.markdown-body :deep(.md-gallery) {
  position: relative;
  margin: 4px calc(-1 * var(--md-gallery-bleed, 0px)) 12px;
}

.markdown-body :deep(.md-gallery__track) {
  display: flex;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  scrollbar-width: none;
  -webkit-overflow-scrolling: touch;

  &::-webkit-scrollbar {
    display: none;
  }

  /* 方形裁切统一节奏（点开灯箱看全图）；盖掉 markdown 基础样式的白底 */
  img {
    flex: none;
    width: 100%;
    aspect-ratio: 1 / 1;
    object-fit: cover;
    scroll-snap-align: start;
    background: var(--color-skeleton);
  }
}

.markdown-body :deep(.md-gallery__count) {
  position: absolute;
  top: 10px;
  right: calc(10px + var(--md-gallery-bleed, 0px));
  z-index: 3;
  padding: 3px 10px;
  border-radius: var(--radius-full);
  background: rgba(0, 0, 0, 0.35);
  color: #fff;
  font-size: 12px;
  line-height: 1.5;
  pointer-events: none;
}

.markdown-body :deep(.post-music) {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 10px 0;
  padding: 8px 12px 8px 8px;
  max-width: 420px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-card);
  cursor: pointer;
  user-select: none;
  transition:
    border-color 0.15s ease,
    box-shadow 0.15s ease;
}

.markdown-body :deep(.post-music:hover) {
  border-color: var(--color-like);
  box-shadow: 0 2px 10px var(--color-like-soft);
}

.markdown-body :deep(.post-music__cover) {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-sm);
  object-fit: cover;
  flex-shrink: 0;
}

.markdown-body :deep(.post-music__meta) {
  flex: 1;
  min-width: 0;
}

.markdown-body :deep(.post-music__title) {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.markdown-body :deep(.post-music__artist) {
  font-size: 12px;
  color: var(--color-text-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.markdown-body :deep(.post-music__play) {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: var(--radius-full);
  background: var(--color-like);
  color: var(--color-button);
  flex-shrink: 0;
}

.markdown-body :deep(.post-music--gone) {
  cursor: default;
}

.markdown-body :deep(.post-music__gone-text) {
  font-size: 13px;
  color: var(--color-text-secondary);
}

/*
 * 表格：跟随主题 token（卡片底 + 标签底做斑马纹），亮暗色都可读。
 * 不再用 github-markdown 的固定浅色行底，避免暗色下白块刺眼。
 */
.markdown-body :deep(table) {
  color: var(--color-text);
  border-color: var(--color-border-strong);
}

.markdown-body :deep(table th),
.markdown-body :deep(table td) {
  padding: 6px 12px;
  color: var(--color-text);
  background-color: var(--color-card);
  border: 1px solid var(--color-border-strong);
}

.markdown-body :deep(table th) {
  font-weight: 600;
  background-color: var(--color-tag-bg);
}

.markdown-body :deep(table tbody tr:nth-child(even) td) {
  background-color: var(--color-tag-bg);
}

.markdown-body :deep(table tbody tr:nth-child(even) th) {
  background-color: var(--color-tag-bg);
}

.markdown-body :deep(.md-mention) {
  color: var(--accent);
  font-weight: inherit;
  background: none;
  padding: 0;
  border-radius: 0;
}

.markdown-body :deep(.md-mention--link) {
  cursor: pointer;

  &:hover {
    text-decoration: underline;
    text-underline-offset: 2px;
  }
}

.markdown-body :deep(.md-code-block) {
  position: relative;
  margin: 10px 0;
}

.markdown-body :deep(.md-code-block pre) {
  margin: 0;
  padding: 10px 12px 10px;
  padding-top: 36px;
  position: relative;
  overflow: auto;
}

.markdown-body :deep(.md-code-block__copy) {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 8px;
  border: 1px solid rgba(255, 255, 255, 0.2);
  border-radius: var(--radius-sm);
  /* 深色代码块（prism 暗色主题）上的半透明黑胶囊 + 白字，亮暗主题通用 */
  background: rgba(0, 0, 0, 0.35);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  font-family: inherit;
  line-height: 1;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    background 0.15s ease,
    border-color 0.15s ease,
    color 0.15s ease;

  &:hover {
    background: rgba(0, 0, 0, 0.55);
    border-color: rgba(255, 255, 255, 0.35);
    color: #fff;
  }
}

.markdown-body :deep(.md-code-block__copy-icon) {
  flex-shrink: 0;
}

.markdown-body :deep(.md-code-block pre code) {
  display: block;
}

/* 代码块固定深色底（prism-tomorrow 是暗色主题）：显式写死，不依赖 github-markdown 与
   prism 两份样式的加载先后（分包后顺序变了，浅色底配浅色 token 会看不清）。 */
.markdown-body :deep(.md-code-block pre),
.markdown-body :deep(.md-code-block pre code) {
  background: #2d2d2d;
  color: #ccc;
}

/* github-markdown-css 只按系统 prefers-color-scheme 切深浅，和站点的「浅色 / 深色 / 跟随系统」
   三态不一致（手动深色时正文是浅色字压深色底）。这里把它的语义变量统一映射到站点 token，
   带 scoped 属性后特异性高于它自己的 .markdown-body，深浅都跟随站点。 */
.markdown-body {
  --fgColor-default: var(--color-text);
  --fgColor-muted: var(--color-text-secondary);
  --fgColor-accent: var(--accent);
  --fgColor-success: var(--color-success);
  --fgColor-attention: var(--color-warning);
  --fgColor-danger: var(--color-error);
  --fgColor-done: #ab7df8;
  --bgColor-default: transparent;
  --bgColor-muted: var(--color-surface-2);
  --bgColor-neutral-muted: var(--color-surface-2);
  --bgColor-attention-muted: var(--color-warning-soft);
  --borderColor-default: var(--color-border-strong);
  --borderColor-muted: var(--color-border);
  --borderColor-neutral-muted: var(--color-border);
  --borderColor-accent-emphasis: var(--color-primary);
  --borderColor-success-emphasis: var(--color-success);
  --borderColor-attention-emphasis: var(--color-warning);
  --borderColor-danger-emphasis: var(--color-error);
  --borderColor-done-emphasis: #8957e5;
  --focus-outlineColor: var(--accent);
}

/* 移动端：正文标题整体压一档。详情页主标题 18px，而 github-markdown 的
   h2 1.5em/h3 1.25em（正文 16px 时为 24/20px）比页题还大，层级倒挂；
   收敛后靠字重与间距分节，长文多级标题仍可辨 */
@media (max-width: 768px) {
  .markdown-body :deep(h1) {
    font-size: 1.125em;
  }

  .markdown-body :deep(h2) {
    font-size: 1.0625em;
    margin-top: 18px;
    margin-bottom: 8px;
  }

  .markdown-body :deep(h3),
  .markdown-body :deep(h4) {
    font-size: 1em;
    margin-top: 14px;
    margin-bottom: 6px;
  }
}
</style>
