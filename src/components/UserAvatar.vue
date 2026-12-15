<script setup lang="ts">
import { computed, ref, useSlots, watch } from 'vue'
import { useRouter } from 'vue-router'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { levelClassHandler, levelNameHandler, levelShortHandler, levelToneHandler } from '@/utils/level'
import UserIdentityIcon from './UserIdentityIcon.vue'

const props = withDefaults(
  defineProps<{
    src: string
    userId?: number
    userIdentity?: string
    userName?: string
    userScore?: number
    /** 自定义称号（满级用户优先显示称号而不是「祖师爷」） */
    userTitle?: string
    /** 为 true 时不渲染内置个人主页链接（由外层 RouterLink 包裹时使用，避免 a 嵌套 a） */
    noProfileLink?: boolean
    /** @deprecated 已废弃，个人主页跳转仅依赖 userId */
    userPhone?: string
    /** compact：评论区等窄场景，缩小头像与字号 */
    size?: 'default' | 'compact'
  }>(),
  { userId: 0, userIdentity: '', userName: '', userScore: 0, userTitle: '', noProfileLink: false, userPhone: undefined, size: 'default' },
)

const slots = useSlots()
const router = useRouter()
const hasReplySlot = computed(() => typeof slots.reply === 'function')
const displaySrc = ref('')

const resolvedUserId = computed(() => {
  const n = Number(props.userId)
  return Number.isFinite(n) && n > 0 ? n : 0
})

const defaultAvatar = computed(() => defaultAvatarFor(resolvedUserId.value))

const profileNavigable = computed(
  () => !props.noProfileLink && resolvedUserId.value > 0,
)

// 小秋是站内固定角色：无论后台给的账号头像是什么，统一用悬浮窗同款头像
const xiaoqiuAvatarUrl = `${import.meta.env.BASE_URL}xiaoqiu-avatar.webp`
const isXiaoqiu = computed(() => props.userName.trim().startsWith('小秋'))

watch(
  () => [props.src, props.userName] as const,
  ([s]) => {
    displaySrc.value = isXiaoqiu.value ? xiaoqiuAvatarUrl : ((s && s.trim()) ? s : defaultAvatar.value)
  },
  { immediate: true },
)

const displayLevel = computed(() => {
  const customTitle = (props.userTitle || '').trim()
  if (scoreAtTop(props.userScore) && customTitle)
    return customTitle
  return props.size === 'compact'
    ? levelShortHandler(props.userScore)
    : levelNameHandler(props.userScore)
})

function scoreAtTop(score: number) {
  return Number(score) >= 5000
}

function onAvatarError() {
  if (isXiaoqiu.value)
    return
  if (displaySrc.value !== defaultAvatar.value)
    displaySrc.value = defaultAvatar.value
}

async function goToProfile() {
  if (!profileNavigable.value)
    return

  await router.push({
    name: 'UserProfile',
    params: { id: String(resolvedUserId.value) },
  })
}

function onProfileClick(event: MouseEvent) {
  if (!profileNavigable.value)
    return
  event.preventDefault()
  event.stopPropagation()
  void goToProfile()
}

function onProfileKeydown(event: KeyboardEvent) {
  if (!profileNavigable.value)
    return
  if (event.key === 'Enter' || event.key === ' ') {
    event.preventDefault()
    event.stopPropagation()
    void goToProfile()
  }
}
</script>

<template>
  <div class="user" :class="{ 'user--has-reply': hasReplySlot, 'user--compact': props.size === 'compact' }">
    <div
      class="user__cluster"
      :class="{ 'user__cluster--link': profileNavigable }"
      :role="profileNavigable ? 'link' : undefined"
      :tabindex="profileNavigable ? 0 : undefined"
      @click="onProfileClick"
      @keydown="onProfileKeydown"
    >
      <div class="user-avatar">
        <img
          class="user-avatar-img"
          :src="displaySrc"
          loading="lazy"
          :alt="resolvedUserId > 0 ? String(resolvedUserId) : '头像'"
          @error="onAvatarError"
        >
        <UserIdentityIcon :identity="props.userIdentity" />
      </div>
      <div
        v-if="props.userName"
        class="user-meta"
      >
        <span
          v-if="props.userScore"
          class="user-level w-fit whitespace-nowrap text-3"
          :class="props.size === 'compact'
            ? `lv-tone-${levelToneHandler(props.userScore)}`
            : levelClassHandler(props.userScore)"
        >{{ displayLevel }}</span>
        <span class="user-name w-fit whitespace-nowrap text-5">{{ props.userName
        }}</span>
      </div>
    </div>
    <div v-if="hasReplySlot" class="user__reply">
      <slot name="reply" />
    </div>
  </div>
</template>

<style lang="scss" scoped>
.user {
  --userImage: 50px;
  width: 100%;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
  box-sizing: border-box;
  font-size: 1.2rem;
  font-weight: bold;
  height: auto;
  min-height: var(--userImage);

  &--has-reply {
    height: auto;
    min-height: var(--userImage);
  }

  &--compact {
    --userImage: 40px;
    width: auto;
    height: auto;
    min-height: var(--userImage);
    font-size: 1rem;

    .user-name {
      font-size: 0.9375rem;
      line-height: 1.4;
    }

    .user-level {
      /* 评论区降噪：短标签药丸（lv-tone-* 与信息流徽章同款），
         替换称号彩虹字与 Lv6 以上倒影，楼层层级信息不再抢戏 */
      padding: 1px 6px;
      border-radius: var(--radius-full);
      font-size: 0.625rem;
      font-weight: 600;
      line-height: 1.4;
      margin-bottom: 2px;
    }
  }
}

.user__cluster {
  display: flex;
  flex-direction: row;
  align-items: flex-start;
  box-sizing: border-box;
  flex: 0 1 auto;
  width: fit-content;
  max-width: 100%;
  min-width: 0;
  min-height: var(--userImage);
  text-decoration: none;
  color: inherit;
  -webkit-tap-highlight-color: transparent;

  &--link {
    cursor: pointer;
    outline: none;

    &:hover,
    &:active,
    &:focus-visible {
      background: transparent;
    }

    &:focus-visible {
      box-shadow: 0 0 0 2px var(--accent-soft);
      border-radius: var(--radius-md);
    }
  }

  .user-name {
    display: inline-block;
    max-width: 100%;
    text-overflow: ellipsis;
    white-space: nowrap;
    overflow: hidden;
    /* 行高留足：中文字形比 normal 行框高，line-height: normal 时 overflow: hidden 会切掉上下缘。
       还要禁止收缩：.user-meta 是列向 flex，overflow: hidden 的 flex 项最小尺寸按 0 算，
       行高调大后名字会被压回 17px、上下被切。 */
    flex-shrink: 0;
    line-height: 1.4;

    color: var(--color-user-text);
  }

  .user-avatar {
    position: relative;
    flex-shrink: 0;
    width: var(--userImage);
    height: var(--userImage);
    display: flex;
    align-items: center;
    justify-content: center;

    .user-avatar-img {
      display: block;
      width: 100%;
      height: 100%;
      border-radius: 50%;
      object-fit: cover;
      /* 占位底与发丝描边走 token，亮暗自适应 */
      background: var(--color-user-avatar-bg);
      box-shadow: 0 0 0 1px var(--color-border);
      filter: none;
    }

    color-scheme: only light;
  }
}

body.dark-mode .user-avatar .user-avatar-img {
  filter: none !important;
}

.user--compact .user__cluster {
  align-items: center;
  gap: 0;
}

.user--compact .user-meta {
  margin-left: 8px;
  justify-content: center;
}

.user__reply {
  width: 100%;
  max-width: 100%;
  font-size: 0.8125rem;
  font-weight: 600;
  line-height: 1.35;
  color: var(--color-text-secondary);
  padding-left: 0;
  box-sizing: border-box;
}

.user-meta {
  position: relative;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  margin-left: 0.25rem;
  height: 100%;
  min-width: 0;
  max-width: 100%;
  flex: 0 1 auto;
  text-align: left;
}

.user-level {
  position: relative;
  flex-shrink: 0;
  line-height: 1.15;
  margin-bottom: 1px;
}

.level-undefined {
  text-shadow:
    0.2em 0.2em var(--color-level-undefined-box-shadow),
    -0.2em -0.2em var(--color-level-undefined-box-shadow);
}
.level-0 {
  color: #18b5ca;
}
.level-1 {
  color: #378814;
}
.level-2 {
  color: #d74a4a;
}
.level-3 {
  color: rgb(240, 133, 39);
}
.level-4 {
  background: linear-gradient(45deg, #ff7d7d, #ff5a99, #e376e5, #9a7ef8);
  color: transparent;
  background-clip: text;
  background-size: 300% 300%;
  animation: change-color 5s ease infinite;
}
.level-5 {
  background: linear-gradient(45deg, #ff7d7d, #ff5a99, #e376e5, #9a7ef8);
  background-size: 300% 300%;
  color: transparent;
  background-clip: text;
  animation: change-color 5s ease infinite;
}
.level-6 {
  background: linear-gradient(45deg, #ff7d7d, #ff5a99, #e376e5, #9a7ef8);
  background-size: 300% 300%;
  color: transparent;
  background-clip: text;
  animation: change-color 5s ease infinite;
}
.level-6::before {
  content: 'Lv6 专家';
  position: absolute;
  transform: rotateX(180deg);
  transform-origin: bottom;
  line-height: 32px;
  background: linear-gradient(0deg, #9a7ef8 0, transparent 80%);
  background-clip: text;
  -webkit-background-clip: text;
  color: transparent;
  opacity: 0.5;
}
.level-7 {
  background: linear-gradient(45deg, #ff7d7d, #ff5a99, #e376e5, #9a7ef8);
  color: transparent;
  background-clip: text;
  -webkit-background-clip: text;
  animation: change-color 5s ease infinite;
  background-size: 300% 300%;
}
.level-7::before {
  content: 'Lv7 大神';
  transform: rotateX(180deg);
  position: absolute;
  transform-origin: bottom;
  line-height: 32px;
  background: linear-gradient(
    45deg,
    #ff7d7d3e,
    #ff5a993e,
    #e376e53e,
    #9a7ef83e,
    transparent,
    #9a7ef73e,
    #e376e53e,
    #ff5a993e,
    #ff7d7d3e
  );
  background-size: 300% 300%;
  color: transparent;
  background-clip: text;
  animation: change-color 5s ease infinite;
  opacity: 0.5;
}
.level-8 {
  text-shadow:
    2px 2px 4px rgba(0, 0, 0, 0.3),
    -2px -2px 4px rgba(255, 255, 255, 0.3);
}
.level-8::before {
  content: '祖师爷';
  transform: rotateX(160deg) skew(10deg);
  position: absolute;
  transform-origin: bottom;
  line-height: 32px;
  background: linear-gradient(
    45deg,
    #ff7d7d,
    #ff5a99,
    #e376e5,
    #9a7ef8,
    transparent,
    #9a7ef8,
    #e376e5,
    #ff5a99,
    #ff7d7d
  );
  background-size: 300% 300%;
  color: transparent;
  background-clip: text;
  -webkit-background-clip: text;
  animation: change-color 5s ease infinite;
  opacity: 0.25;
}

@keyframes change-color {
  0% {
    background-position: 0% 50%;
  }
  50% {
    background-position: 100% 50%;
  }
  100% {
    background-position: 0% 50%;
  }
}
</style>
