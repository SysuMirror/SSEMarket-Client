<script setup lang="ts">
import type { Ref } from 'vue'
import type { Post } from '@/types/post'
import { Icon } from '@iconify/vue'
import { computed, inject, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { pinPost, unpinPost } from '@/api/browse/getPost'

import { delPost, updatePostPrivacy } from '@/api/editPostAndComment/editPost'
import { likePost, savePost } from '@/api/SaveAndLike/SaveAndLike'
import { showMsg } from '@/components/MessageBox'
import { captureDetailCover, textCoverColorFor } from '@/composables/useDetailCover'
import { applyPostMutation, usePostStore } from '@/store/postStore'
import { useUserStore } from '@/store/userStore'
import { debounceAsync } from '@/utils/debounced'
import { levelShortHandler, levelToneHandler } from '@/utils/level'
import { extractPostImages } from '@/utils/postImages'
import { isPostOwner } from '@/utils/postOwner'

import BasicInfo from '../BasicInfo.vue'
import UserAvatar from '../UserAvatar.vue'
import UserButton from '../UserButton.vue'
import VoteLink from '../VoteLink.vue'
import BasicCard from './BasicCard.vue'

const { isDense, post, isNew, noSave = false } = defineProps<{
  isDense?: boolean
  post: Post
  isNew?: boolean
  noSave?: boolean
}>()

// pin/unpin 后需要刷新主页置顶列表。
// emit 事件让父级(HomeView)调用 store.refreshPinned。
const pinEmits = defineEmits<{ pinChange: [pinned: boolean] }>()

const router = useRouter()

const { updatePost } = usePostStore()

const { userInfo } = useUserStore()

const isSelf = computed(() => isPostOwner(post, userInfo))

// 是否显示置顶按钮:仅自己的帖子可见,后端校验主页分区+权限。
// 非主页帖点置顶会被后端拒绝,不影响系统。
const canPinPost = computed(() => isSelf.value)

/** 提取帖子预览图：共享工具（与详情弹层媒体区同源，避免两处逻辑漂移） */
const previewImages = computed<string[]>(() => extractPostImages(post, 9))

/** 封面图：瀑布流卡片只展示首图，其余以数量角标提示 */
const coverImage = computed(() => previewImages.value[0] || '')
const coverCount = computed(() => previewImages.value.length)

/** 封面淡入：网络加载期间 img 透明、露容器 skeleton 占位底色，加载完成后淡入 */
const coverLoaded = ref(false)
/** 封面加载失败：img 保持透明，改显占位图标避免死白 */
const coverFailed = ref(false)
const coverImgEl = ref<HTMLImageElement | null>(null)

onMounted(() => {
  const el = coverImgEl.value
  // KeepAlive 恢复或浏览器缓存命中时 load 事件可能已错过：已完整解码则直接置就绪
  if (el?.complete && el.naturalWidth > 0)
    coverLoaded.value = true
})

// 同一卡片实例换帖复用时重置淡入与失败态，让新封面重新走占位到淡入
watch(coverImage, () => {
  coverLoaded.value = false
  coverFailed.value = false
})

function onCoverError() {
  coverFailed.value = true
}

/** PC 端点卡片打开详情弹层（路由由 PostDetail 按 isPC 决定形态），移动端普通跳转 */
const isPC = inject<Ref<boolean>>('isPC', ref(false))
const detailRoute = computed(() => `/postdetail/${post.PostID}`)

/** 纯文字帖的浅彩引号封面：按 PostID 稳定轮换色板，暗色由 CSS 压暗混色 */
const textCoverColor = computed(() => textCoverColorFor(post.PostID))

/** 点击瞬间捕获封面视口矩形，供详情弹层做容器生长动效（FLIP）；同时携带帖子摘要供弹层乐观渲染 */
function onCardClick(e: MouseEvent) {
  if (!isPC.value || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
    return
  const link = e.currentTarget as HTMLElement
  const coverEl = link.querySelector<HTMLElement>('[data-note-cover]')
  if (!coverEl)
    return
  const rect = coverEl.getBoundingClientRect()
  if (rect.width < 8 || rect.height < 8)
    return
  captureDetailCover({
    src: coverImage.value,
    pastel: coverImage.value ? undefined : textCoverColor.value,
    title: post.Title,
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
    radius: 12,
  })
  // 阻断链接默认导航，改为带帖子摘要的编程跳转：弹层生长动画期间右栏即有内容
  e.preventDefault()
  router.push({
    path: detailRoute.value,
    state: {
      postPreview: JSON.stringify({
        PostID: post.PostID,
        Title: post.Title,
        Content: post.Content,
        PostTime: post.PostTime,
        Photos: post.Photos,
        UserAvatar: post.UserAvatar,
        UserName: post.UserName,
        UserIdentity: post.UserIdentity,
        UserScore: post.UserScore,
        IsAnonymous: post.IsAnonymous,
        IsLiked: post.IsLiked,
        IsSaved: post.IsSaved,
        Like: post.Like,
        Comment: post.Comment,
        Browse: post.Browse,
      }),
    },
  })
}

/** 热门评论纯文本预览:去掉 markdown 图片语法,只保留文字 */
const hotCommentExcerpt = computed(() => {
  const raw = post.HotComment?.content || ''
  const cleaned = raw.replace(/!\[[^\]]*\]\([^)]*\)/g, '').trim()
  if (cleaned.length <= 50)
    return cleaned
  return `${cleaned.slice(0, 50)}…`
})

/** 卡片脚部悬停提示用的完整时间 */
const postTimeText = computed(() => {
  return new Date(post.PostTime).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
})

const profileOwnerId = computed(() => {
  const p = post
  const n = Number(p.UserID ?? (p as { userID?: number }).userID ?? (p as { user_id?: number }).user_id)
  if (Number.isFinite(n) && n > 0)
    return n
  return 0
})

async function like() {
  try {
    await likePost(post.PostID, userInfo.phone)
    useCustomEvent('like')
  }
  catch (e) {
    showMsg('失败', 'error')
    console.error(e)
  }
}

const handleUserActionDebounce = debounceAsync(handleUserAction)
async function handleUserAction(type: 'delete' | 'save' | 'privacy' | 'pin' | 'unpin') {
  switch (type) {
    case 'save': {
      try {
        const { ok, msg, isSaved } = await savePost(
          post.PostID,
          userInfo.phone,
        )
        if (!ok) {
          showMsg(msg || '失败了:-(', 'error')
          return
        }
        useCustomEvent('save', isSaved ?? !post.IsSaved)
      }
      catch (e) {
        console.error(e)
        showMsg('失败了:-(', 'error')
      }
      break
    }
    case 'delete': {
      try {
        await delPost(post.PostID)
        useCustomEvent('delete')
      }
      catch (error) {
        console.error(error)
        showMsg('删除失败，请稍后再试', 'error')
      }
      break
    }
    case 'privacy': {
      try {
        const nextPrivate = !post.IsPrivate
        await updatePostPrivacy(post.PostID, userInfo.phone, nextPrivate)
        useCustomEvent('privacy', nextPrivate)
        showMsg(nextPrivate ? '已设为仅自己可见' : '已公开', 'success')
      }
      catch (error) {
        console.error(error)
        showMsg('设置失败，请稍后再试', 'error')
      }
      break
    }
    case 'pin': {
      try {
        const { ok, msg } = await pinPost(post.PostID)
        if (!ok) {
          showMsg(msg || '置顶失败', 'error')
          return
        }
        post.IsPinned = true
        showMsg('已置顶 1 小时', 'success')
        // 通知上层刷新置顶列表(主页场景下 store 会重置 pinnedPosts)
        usePinCustomEvent(true)
      }
      catch (error) {
        console.error(error)
        showMsg('置顶失败，请稍后再试', 'error')
      }
      break
    }
    case 'unpin': {
      try {
        const { ok, msg } = await unpinPost(post.PostID)
        if (!ok) {
          showMsg(msg || '取消置顶失败', 'error')
          return
        }
        post.IsPinned = false
        showMsg('已取消置顶', 'success')
        usePinCustomEvent(false)
      }
      catch (error) {
        console.error(error)
        showMsg('取消置顶失败，请稍后再试', 'error')
      }
      break
    }
  }
}

function usePinCustomEvent(pinned: boolean) {
  pinEmits('pinChange', pinned)
}

function useCustomEvent(type: 'delete' | 'save' | 'like' | 'privacy', value?: boolean) {
  const synced = type === 'save'
    ? updatePost(post.PostID, type, undefined, value)
    : updatePost(post.PostID, type, value)
  if (!synced && (type === 'like' || type === 'save' || type === 'privacy')) {
    if (type === 'save' && typeof value === 'boolean')
      post.IsSaved = value
    else
      applyPostMutation(post, type, value)
  }
}
</script>

<template>
  <!-- 紧凑管理模式（个人主页管理等）：保留原列表卡结构 -->
  <BasicCard v-if="isDense" class="feed-card post-card post-card--dense" :class="{ 'new-post': isNew }">
    <div v-if="isSelf" class="post-card__dense-toolbar">
      <UserButton
        class="post-card__toolbar"
        compact
        no-save
        :is-self="true"
        :is-private="!!post.IsPrivate"
        :can-pin="canPinPost"
        :is-pinned="!!post.IsPinned"
        @user-action="handleUserActionDebounce"
      />
    </div>
    <div class="extension-slot">
      <slot name="right-extension" />
    </div>
    <RouterLink class="post-card__link" :to="`/postdetail/${post.PostID}`">
      <div class="post-card__title-wrap">
        <span v-if="post.IsPinned" class="post-card__pinned-badge">
          <Icon icon="tabler:pinned-filled" width="11" height="11" aria-hidden="true" />
          置顶
        </span>
        <span v-if="post.IsPrivate" class="post-card__private-badge">仅自己可见</span>
        <h3 class="post-card__title">
          {{ post.Title || '' }}
        </h3>
      </div>
    </RouterLink>
    <div class="extension-slot">
      <slot name="center-extension" />
    </div>
    <BasicInfo
      :is-dense="true"
      :time="post.PostTime"
      :browse="post.Browse"
      :comment="post.Comment"
      :is-like="post.IsLiked"
      :like="post.Like"
      @like-change="like"
    />
  </BasicCard>

  <!-- 瀑布流笔记卡：封面 + 标题 + 作者/互动脚部 -->
  <article
    v-else
    class="note-card"
    :class="{ 'note-card--pinned': post.IsPinned }"
  >
    <RouterLink class="note-card__link" :to="detailRoute" @click="onCardClick">
      <div v-if="coverImage" data-note-cover class="note-card__cover">
        <img
          ref="coverImgEl"
          :src="coverImage"
          loading="lazy"
          decoding="async"
          class="note-card__cover-img"
          :class="{ 'note-card__cover-img--loaded': coverLoaded }"
          alt=""
          @load="coverLoaded = true"
          @error="onCoverError"
        >
        <span v-if="coverFailed" class="note-card__cover-failed" aria-hidden="true">
          <Icon icon="tabler:photo-off" width="24" height="24" />
        </span>
        <span v-if="coverCount > 1" class="note-card__cover-count">
          <Icon icon="tabler:stack-2" width="13" height="13" aria-hidden="true" />
          {{ coverCount }}
        </span>
      </div>
      <div v-else data-note-cover class="note-card__text-cover" :style="{ '--text-cover-bg': textCoverColor }">
        <Icon icon="tabler:quote-filled" width="30" height="30" class="note-card__text-cover-quote" aria-hidden="true" />
        <p class="note-card__text-cover-title">
          {{ post.Title || '' }}
        </p>
        <span class="note-card__text-cover-mark" aria-hidden="true" />
      </div>
      <div class="note-card__body">
        <div v-if="post.IsPinned || post.IsPrivate || isNew" class="note-card__chips">
          <span v-if="post.IsPinned" class="note-card__chip note-card__chip--pin">
            <Icon icon="tabler:pinned-filled" width="11" height="11" aria-hidden="true" />
            置顶
          </span>
          <span v-if="isNew" class="note-card__chip note-card__chip--new">NEW</span>
          <span v-if="post.IsPrivate" class="note-card__chip">仅自己可见</span>
        </div>
        <h3 v-if="coverImage" class="note-card__title">
          {{ post.Title || '' }}
        </h3>
        <p v-if="post.HotComment && hotCommentExcerpt" class="note-card__hot">
          <Icon icon="tabler:message-circle" width="13" height="13" aria-hidden="true" />
          <span class="note-card__hot-text">{{ post.HotComment.userName || '匿名用户' }}：{{ hotCommentExcerpt }}</span>
        </p>
      </div>
    </RouterLink>
    <div class="extension-slot">
      <slot name="right-extension" />
    </div>
    <footer class="note-card__footer">
      <UserAvatar
        class="note-card__avatar"
        size="compact"
        :src="post.UserAvatar"
        :user-id="profileOwnerId"
        :user-identity="post.UserIdentity"
        :user-score="0"
        :user-phone="post.UserTelephone"
      />
      <span class="note-card__author" :title="postTimeText">{{ post.UserName }}</span>
      <span
        v-if="post.UserScore >= 0 && !post.IsAnonymous"
        class="note-card__level"
        :class="`lv-tone-${levelToneHandler(post.UserScore)}`"
        :title="`作者等级（经验 ${post.UserScore}）`"
      >{{ levelShortHandler(post.UserScore) }}</span>
      <VoteLink :post-i-d="post.PostID" variant="muted" class="note-card__vote" />
      <span class="note-card__spacer" />
      <button
        type="button"
        class="note-card__stat"
        :class="{ 'note-card__stat--liked': post.IsLiked }"
        :aria-pressed="!!post.IsLiked"
        aria-label="点赞"
        @click.prevent.stop="like"
      >
        <Icon :icon="post.IsLiked ? 'tabler:heart-filled' : 'tabler:heart'" width="17" height="17" aria-hidden="true" />
        <span>{{ post.Like < 0 ? 0 : post.Like }}</span>
      </button>
      <RouterLink class="note-card__stat note-card__stat--muted" :to="`/postdetail/${post.PostID}`" aria-label="评论数">
        <Icon icon="tabler:message-circle" width="17" height="17" aria-hidden="true" />
        <span>{{ post.Comment < 0 ? 0 : post.Comment }}</span>
      </RouterLink>
    </footer>
    <div class="extension-slot">
      <slot name="center-extension" />
    </div>
    <!-- 收藏/置顶/可见性等管理操作：悬停浮现在封面右上角 -->
    <div v-if="isSelf || !noSave" class="note-card__actions">
      <UserButton
        compact
        :is-saved="post.IsSaved"
        :is-self="isSelf"
        :is-private="!!post.IsPrivate"
        :no-save="noSave"
        :can-pin="canPinPost"
        :is-pinned="!!post.IsPinned"
        @user-action="handleUserActionDebounce"
      />
    </div>
  </article>
</template>

<style scoped lang="scss">
/* ===== 紧凑管理卡（dense） ===== */
.post-card__dense-toolbar {
  display: flex;
  justify-content: flex-end;
  margin-bottom: 4px;
}

.post-card__toolbar {
  flex-shrink: 0;
}

.post-card__link {
  display: block;
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;
}

.post-card__title-wrap {
  margin-top: 2px;
}

.post-card--dense .post-card__title-wrap {
  margin-top: 0;
}

.post-card__pinned-badge {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-bottom: 4px;
  padding: 2px 8px;
  border-radius: var(--radius-sm, 4px);
  background: var(--color-primary);
  color: #fff;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.5px;
  box-shadow: 0 1px 3px color-mix(in srgb, var(--accent) 40%, transparent);
}

.post-card__private-badge {
  display: inline-flex;
  align-items: center;
  margin-bottom: 4px;
  padding: 2px 7px;
  border-radius: var(--radius-sm, 4px);
  background: var(--accent-soft);
  color: var(--accent);
  font-size: 11px;
  font-weight: 600;
}

.post-card__title {
  margin: 0 0 4px;
  font-size: 1.0625rem;
  font-weight: 600;
  line-height: 1.35;
  color: var(--color-text);
  /* 防溢出：长英文/URL 在列表卡标题内断行，不撑破容器 */
  overflow-wrap: anywhere;
  word-break: break-word;
}

.extension-slot {
  position: relative;
}

/* ===== 瀑布流笔记卡 ===== */
.note-card {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  min-width: 0;
  border-radius: var(--radius-lg);
  -webkit-tap-highlight-color: transparent;
}

.note-card__link {
  display: block;
  color: inherit;
  text-decoration: none;
  -webkit-tap-highlight-color: transparent;

  /* 触控按压反馈：内容轻微变暗（对齐参考产品的按压手感），松手即复 */
  &:active {
    opacity: 0.82;
  }
}

.note-card__cover {
  position: relative;
  aspect-ratio: 3 / 4;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-skeleton);
  /* 隔离子元素 transform，修复 Safari 圆角裁剪失效 */
  transform: translateZ(0);
}

/* 封面加载淡入：就绪前 img 透明露容器 skeleton 占位底色，完成后 0.4s 淡入 */
.note-card__cover-img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  opacity: 0;
  transition: opacity 0.4s ease;
}

.note-card__cover-img--loaded {
  opacity: 1;
}

/* 封面加载失败：skeleton 底上居中占位图标，避免死白 */
.note-card__cover-failed {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--color-text-muted);
}

/* 悬停：封面加暗遮罩（与主流瀑布流社区一致），无位移无缩放 */
.note-card__cover::after,
.note-card__text-cover::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(0, 0, 0, 0);
  transition: background 0.15s ease;
  pointer-events: none;
}

@media (hover: hover) {
  .note-card:hover .note-card__cover::after,
  .note-card:hover .note-card__text-cover::after {
    background: rgba(0, 0, 0, 0.08);
  }
}

.note-card__cover-count {
  position: absolute;
  top: 8px;
  right: 8px;
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 9px;
  border-radius: var(--radius-full);
  /* 纯色深底：叠在浅色文字封面上白字也要够清楚（0.4 黑叠浅灰只有 3:1） */
  background: rgba(15, 23, 42, 0.78);
  color: #fff;
  font-size: 12px;
  font-weight: 500;
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);
}

.note-card__body {
  padding: 8px 2px 0;
  min-width: 0;
}

.note-card__chips {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 4px;
}

.note-card__chip {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 8px;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  color: var(--color-text-secondary);
  font-size: 11px;
  font-weight: 500;

  &--pin {
    background: var(--accent-soft);
    color: var(--accent);
  }

  &--new {
    background: var(--color-unread-bg);
    color: var(--color-unread-text);
    font-weight: 700;
    letter-spacing: 0.5px;
  }
}

.note-card__title {
  margin: 0;
  font-size: 14px;
  line-height: 1.45;
  font-weight: 600;
  color: var(--color-text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  /* 老版 WebKit 在 -webkit-box 截断容器里 anywhere 不生效，补 break-word 兜底 */
  word-break: break-word;
}

.note-card__hot {
  display: flex;
  align-items: center;
  gap: 4px;
  margin: 6px 0 0;
  font-size: 12px;
  color: var(--color-text-muted);
  min-width: 0;
}

.note-card__hot-text {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 纯文字帖：浅彩引号封面（按 PostID 轮换色板，暗色下压暗混色） */
.note-card__text-cover {
  position: relative;
  box-sizing: border-box;
  aspect-ratio: 3 / 4;
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: 22px 18px;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--text-cover-bg, var(--color-tag-bg));
}

.note-card__text-cover-quote {
  position: absolute;
  top: 14px;
  left: 14px;
  color: rgba(0, 0, 0, 0.22);
}

.note-card__text-cover-title {
  margin: 0;
  max-width: 100%;
  font-size: 15px;
  line-height: 1.5;
  font-weight: 600;
  color: var(--color-text);
  display: -webkit-box;
  /* 179px 窄列里标题收敛到四行：保持「文字即封面」的构图但不再占满，
     与图片卡两行标题的信息量差距收窄 */
  -webkit-line-clamp: 4;
  -webkit-box-orient: vertical;
  overflow: hidden;
  overflow-wrap: anywhere;
  /* 老版 WebKit 在 -webkit-box 截断容器里 anywhere 不生效，补 break-word 兜底，
     防长英文/URL 在浅彩文字卡内横向撑破裁切 */
  word-break: break-word;
}

.note-card__text-cover-mark {
  position: absolute;
  right: 16px;
  bottom: 14px;
  width: 22px;
  height: 3px;
  border-radius: 2px;
  background: rgba(0, 0, 0, 0.22);
}

/* 置顶帖：封面/文字卡加主色描边锚点 */
.note-card--pinned {
  .note-card__cover,
  .note-card__text-cover {
    box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--accent) 55%, transparent);
  }
}

.note-card__footer {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 8px 2px 0;
  min-width: 0;
}

.note-card__avatar {
  flex-shrink: 0;
}

/* 信息流小头像（20px）不叠身份角标——占比过大且无法辨识，作者身份进详情页可见 */
.note-card__footer :deep(.user-identity) {
  display: none;
}

/* UserAvatar 根元素自带 --userImage 声明，须在同一元素上覆盖 */
.note-card__avatar.user--compact {
  --userImage: 20px;
}

/* 触屏：头像放大到 40px，保证点按面积（桌面保留 20px 的紧凑排版） */
@media (hover: none) and (pointer: coarse), (max-width: 768px) {
  .note-card__avatar.user--compact {
    --userImage: 40px;
  }
}

.note-card__author {
  font-size: 12px;
  color: var(--color-text-secondary);
  max-width: 38%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

/* 作者等级短徽章：Lv 数字形式，按等级段着色（低灰/中蓝/高橙/顶级红） */
.note-card__level {
  flex-shrink: 0;
  padding: 1px 5px;
  border-radius: var(--radius-sm);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 1.5;
}

.note-card__vote {
  flex-shrink: 1;
  min-width: 0;
}

.note-card__spacer {
  flex: 1;
}

.note-card__stat {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
  margin: 0;
  padding: 3px 7px;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 12px;
  font-weight: 500;
  text-decoration: none;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }

  &--liked,
  &--liked:hover {
    background: transparent;
    color: var(--color-like);
  }

  &--muted {
    text-decoration: none;
  }
}

/* 点亮瞬间的小弹跳：keyframes 定义在全局 common-ui.scss，与数据条/评论点赞共用同一动效 */
.note-card__stat--liked svg {
  animation: like-pop 0.3s ease;
}

/* 手机单列：封面改为横向比例，避免文字帖 3:4 高封面造成大块留白。 */
@media screen and (max-width: 768px) {
  .note-card__cover,
  .note-card__text-cover {
    aspect-ratio: 16 / 10;
  }

  .note-card__text-cover {
    padding: 18px 20px;
  }

  .note-card__text-cover-title {
    font-size: 17px;
    -webkit-line-clamp: 2;
  }
}

/* 窄列（移动端双列）：隐藏投票入口与评论数，保留作者名与点赞数。
   双类名 + 置于基础规则之后，避免同权重 display 被覆盖 */
@media screen and (max-width: 480px) {
  .note-card__vote,
  .note-card__stat.note-card__stat--muted {
    display: none;
  }

  .note-card__author {
    max-width: 46%;
  }
}

.note-card__actions {
  position: absolute;
  top: 8px;
  right: 8px;
  z-index: 4;
  display: flex;
  opacity: 0;
  transition: opacity 0.15s ease;
  border-radius: var(--radius-full);
  background: var(--color-nav-bg);
  box-shadow: 0 2px 10px rgba(0, 0, 0, 0.14);
  padding: 2px 4px;
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
}

.note-card:hover .note-card__actions,
.note-card:focus-within .note-card__actions {
  opacity: 1;
}

@media (hover: none) {
  .note-card__actions {
    opacity: 1;
  }
}
</style>

<style lang="scss">
/* 非 scoped：scoped 内 :global(body.dark-mode) 后代选择器会被编译器丢弃，
   暗色下浅彩文字卡压暗必须走独立全局块 */
body.dark-mode .note-card__text-cover {
  background: color-mix(in srgb, var(--text-cover-bg, #ffffff) 22%, #262626);
}

body.dark-mode .note-card__text-cover-quote {
  color: rgba(255, 255, 255, 0.3);
}

body.dark-mode .note-card__text-cover-mark {
  background: rgba(255, 255, 255, 0.3);
}
</style>
