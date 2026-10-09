<script setup lang="ts">
import type { UserRankItem, VoteRankItem } from '@/api/vote/vote'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { getPostRanking, getUserRanking } from '@/api/vote/vote'
import { showMsg } from '@/components/MessageBox'

type RankTab = 'post' | 'user'

const activeTab = ref<RankTab>('post')
const postRanking = ref<VoteRankItem[]>([])
const userRanking = ref<UserRankItem[]>([])
const loading = ref(true)
const avatarFailed = ref<Record<number, boolean>>({})

const subtitle = computed(() => {
  if (activeTab.value === 'post')
    return '按得票数排序 · 前 100 名'
  return '获赞与获票合计 · 前 100 名'
})

const currentList = computed(() => {
  return activeTab.value === 'post' ? postRanking.value : userRanking.value
})

const isEmpty = computed(() => !loading.value && currentList.value.length === 0)

const postTopThree = computed(() => postRanking.value.slice(0, 3))
const postRestList = computed(() => postRanking.value.slice(3))
const userTopThree = computed(() => userRanking.value.slice(0, 3))
const userRestList = computed(() => userRanking.value.slice(3))

function rankTier(index: number): 'gold' | 'silver' | 'bronze' | 'default' {
  if (index === 0)
    return 'gold'
  if (index === 1)
    return 'silver'
  if (index === 2)
    return 'bronze'
  return 'default'
}

function rankMedalIcon(index: number) {
  if (index === 0)
    return 'tabler:crown'
  if (index === 1)
    return 'tabler:medal'
  if (index === 2)
    return 'tabler:award'
  return ''
}

function userNameAvatarText(userName: string) {
  const name = userName.trim()
  if (!name)
    return '用'
  const chars = [...name]
  if (/^[\u4E00-\u9FFF]/.test(chars[0]))
    return chars[0]
  if (chars.length >= 2 && /^[a-z]/i.test(chars[0]))
    return (chars[0] + chars[1]).toUpperCase()
  return chars[0].toUpperCase()
}

function displayUserName(item: UserRankItem) {
  return item.userName?.trim() || '匿名用户'
}

function userAvatarSrc(item: UserRankItem) {
  if (avatarFailed.value[item.userID])
    return ''
  const url = item.avatarURL?.trim()
  return url || ''
}

function shouldShowAvatarFallback(item: UserRankItem) {
  return avatarFailed.value[item.userID] || !item.avatarURL?.trim()
}

function onUserAvatarError(userID: number) {
  avatarFailed.value = { ...avatarFailed.value, [userID]: true }
}

function formatCount(n: number) {
  if (n >= 10000)
    return `${(n / 10000).toFixed(1)}w`
  if (n >= 1000)
    return `${(n / 1000).toFixed(1)}k`
  return String(n)
}

async function loadRanking() {
  loading.value = true
  avatarFailed.value = {}
  try {
    if (activeTab.value === 'post')
      postRanking.value = await getPostRanking()
    else
      userRanking.value = await getUserRanking()
  }
  catch (e) {
    console.error(e)
    showMsg('获取排行榜失败')
  }
  finally {
    loading.value = false
  }
}

watch(activeTab, () => {
  loadRanking()
})

onMounted(() => {
  loadRanking()
})
</script>

<template>
  <div class="ranking-page">
    <header class="ranking-page__hero">
      <div class="ranking-page__hero-top">
        <div class="ranking-page__hero-text">
          <h1 class="ranking-page__title">
            排行榜
          </h1>
          <p class="ranking-page__subtitle">
            {{ subtitle }}
          </p>
        </div>
        <RouterLink to="/vote" class="ranking-page__cta">
          去投票
        </RouterLink>
      </div>

      <!-- 榜单切换：频道式胶囊 chips -->
      <div
        class="ranking-page__switch"
        role="tablist"
        aria-label="榜单类型"
      >
        <button
          type="button"
          class="ranking-page__switch-option"
          :class="{ 'ranking-page__switch-option--active': activeTab === 'post' }"
          role="tab"
          :aria-selected="activeTab === 'post'"
          @click="activeTab = 'post'"
        >
          <Icon icon="tabler:flame" width="15" height="15" aria-hidden="true" />
          优质榜
        </button>
        <button
          type="button"
          class="ranking-page__switch-option"
          :class="{ 'ranking-page__switch-option--active': activeTab === 'user' }"
          role="tab"
          :aria-selected="activeTab === 'user'"
          @click="activeTab = 'user'"
        >
          <Icon icon="tabler:users" width="15" height="15" aria-hidden="true" />
          用户榜
        </button>
      </div>
    </header>

    <section class="ranking-page__body" :aria-busy="loading">
      <!-- 骨架屏 -->
      <div v-if="loading" class="ranking-page__loading">
        <div class="ranking-page__podium-skeleton">
          <span v-for="i in 3" :key="i" class="ranking-page__podium-skeleton-card" />
        </div>
        <div class="ranking-page__list-skeleton">
          <div
            v-for="i in 5"
            :key="i"
            class="ranking-page__row-skeleton"
          />
        </div>
      </div>

      <!-- 空状态 -->
      <div v-else-if="isEmpty" class="ranking-page__empty">
        <div class="ranking-page__empty-icon-wrap">
          <Icon icon="tabler:chart-bar-off" width="36" height="36" aria-hidden="true" />
        </div>
        <p class="ranking-page__empty-title">
          暂无数据
        </p>
        <p class="ranking-page__empty-hint">
          投票或互动后，榜单会在这里更新
        </p>
      </div>

      <template v-else>
        <!-- 前三名领奖台 -->
        <div v-if="(activeTab === 'post' ? postTopThree : userTopThree).length" class="ranking-page__podium">
          <template v-if="activeTab === 'post'">
            <RouterLink
              v-for="(item, index) in postTopThree"
              :key="item.postID"
              :to="`/postdetail/${item.postID}`"
              class="ranking-page__podium-card"
              :class="[
                `ranking-page__podium-card--${rankTier(index)}`,
                { 'ranking-page__podium-card--center': index === 0 },
              ]"
            >
              <span class="ranking-page__podium-rank" :class="`ranking-page__podium-rank--${rankTier(index)}`">
                <Icon
                  v-if="rankMedalIcon(index)"
                  :icon="rankMedalIcon(index)"
                  width="13"
                  height="13"
                  aria-hidden="true"
                />
                <span v-else>{{ index + 1 }}</span>
              </span>
              <span class="ranking-page__podium-title">{{ item.title }}</span>
              <span class="ranking-page__podium-stat">
                <Icon icon="tabler:heart-filled" width="12" height="12" aria-hidden="true" />
                {{ formatCount(item.voteCount) }} 票
              </span>
              <span v-if="item.partition" class="ranking-page__podium-tag">{{ item.partition }}</span>
            </RouterLink>
          </template>

          <template v-else>
            <RouterLink
              v-for="(item, index) in userTopThree"
              :key="item.userID"
              :to="`/user/${item.userID}`"
              class="ranking-page__podium-card ranking-page__podium-card--user"
              :class="[
                `ranking-page__podium-card--${rankTier(index)}`,
                { 'ranking-page__podium-card--center': index === 0 },
              ]"
            >
              <span class="ranking-page__podium-rank" :class="`ranking-page__podium-rank--${rankTier(index)}`">
                <Icon
                  v-if="rankMedalIcon(index)"
                  :icon="rankMedalIcon(index)"
                  width="13"
                  height="13"
                  aria-hidden="true"
                />
                <span v-else>{{ index + 1 }}</span>
              </span>
              <span
                class="ranking-page__podium-avatar"
                :class="`ranking-page__podium-avatar--${rankTier(index)}`"
              >
                <img
                  v-if="!shouldShowAvatarFallback(item)"
                  :src="userAvatarSrc(item)"
                  :alt="displayUserName(item)"
                  loading="lazy"
                  @error="onUserAvatarError(item.userID)"
                >
                <span v-else class="ranking-page__podium-avatar-fallback">
                  {{ userNameAvatarText(displayUserName(item)) }}
                </span>
              </span>
              <span class="ranking-page__podium-title">{{ displayUserName(item) }}</span>
              <span class="ranking-page__podium-stat">
                合计 {{ formatCount(item.rankScore) }}
              </span>
            </RouterLink>
          </template>
        </div>

        <!-- 第 4 名起：行式条目 -->
        <ol v-if="activeTab === 'post' && postRestList.length" class="ranking-page__list">
          <li
            v-for="(item, idx) in postRestList"
            :key="item.postID"
            class="ranking-page__item"
          >
            <RouterLink
              :to="`/postdetail/${item.postID}`"
              class="ranking-page__row"
            >
              <span class="ranking-page__rank-num">{{ idx + 4 }}</span>
              <span class="ranking-page__content">
                <span class="ranking-page__name">{{ item.title }}</span>
                <span class="ranking-page__meta">
                  <span v-if="item.partition" class="ranking-page__tag">
                    {{ item.partition }}
                  </span>
                  <span class="ranking-page__stat">
                    <Icon icon="tabler:heart" width="13" height="13" aria-hidden="true" />
                    {{ formatCount(item.voteCount) }} 票
                  </span>
                </span>
              </span>
              <Icon icon="tabler:chevron-right" class="ranking-page__chevron" width="18" height="18" aria-hidden="true" />
            </RouterLink>
          </li>
        </ol>

        <ol v-else-if="activeTab === 'user' && userRestList.length" class="ranking-page__list">
          <li
            v-for="(item, idx) in userRestList"
            :key="item.userID"
            class="ranking-page__item"
          >
            <RouterLink
              :to="`/user/${item.userID}`"
              class="ranking-page__row"
            >
              <span class="ranking-page__rank-num">{{ idx + 4 }}</span>
              <span class="ranking-page__avatar">
                <img
                  v-if="!shouldShowAvatarFallback(item)"
                  :src="userAvatarSrc(item)"
                  :alt="displayUserName(item)"
                  loading="lazy"
                  @error="onUserAvatarError(item.userID)"
                >
                <span v-else class="ranking-page__avatar-fallback">
                  {{ userNameAvatarText(displayUserName(item)) }}
                </span>
              </span>
              <span class="ranking-page__content">
                <span class="ranking-page__name">{{ displayUserName(item) }}</span>
                <span class="ranking-page__meta">
                  <span class="ranking-page__stat">
                    赞 {{ formatCount(item.receivedLikeNum) }}
                  </span>
                  <span class="ranking-page__stat-divider" aria-hidden="true">·</span>
                  <span class="ranking-page__stat">
                    票 {{ formatCount(item.receivedVoteNum) }}
                  </span>
                  <span class="ranking-page__stat ranking-page__stat--total">
                    合计 {{ formatCount(item.rankScore) }}
                  </span>
                </span>
              </span>
              <Icon icon="tabler:chevron-right" class="ranking-page__chevron" width="18" height="18" aria-hidden="true" />
            </RouterLink>
          </li>
        </ol>
      </template>
    </section>
  </div>
</template>

<style scoped lang="scss">
.ranking-page {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 0 16px calc(2rem + env(safe-area-inset-bottom, 0px));
  box-sizing: border-box;
  color: var(--color-text);
}

.ranking-page__hero {
  margin: 0 0 14px;
}

.ranking-page__hero-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.ranking-page__hero-text {
  min-width: 0;
  flex: 1;
}

.ranking-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--color-text);
}

.ranking-page__subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 1.4;
  font-weight: 400;
  color: var(--color-text-secondary);
}

/* 榜单切换：频道式胶囊 chips（激活浅灰底，克制不用主色） */
.ranking-page__switch {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 12px 0 0;
}

.ranking-page__switch-option {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 34px;
  margin: 0;
  padding: 0 16px;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition:
    color 0.15s ease,
    background 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }

  &--active {
    color: var(--color-text);
    background: var(--color-tag-bg);
    font-weight: 700;

    &:hover {
      color: var(--color-text);
      background: var(--color-tag-bg);
    }
  }
}

/* 领奖台：左银、中金、右铜 */
.ranking-page__podium {
  display: grid;
  grid-template-columns: 1fr 1.12fr 1fr;
  gap: 8px;
  align-items: end;
  margin-bottom: 12px;
  min-height: 0;

  .ranking-page__podium-card:nth-child(1) {
    order: 2;
  }

  .ranking-page__podium-card:nth-child(2) {
    order: 1;
  }

  .ranking-page__podium-card:nth-child(3) {
    order: 3;
  }
}

/* 领奖台卡：可点按列表卡，hover 才浮起；冠军卡微升 + 浮影 */
.ranking-page__podium-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 14px 10px 12px;
  text-decoration: none;
  color: inherit;
  background: var(--color-card);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
  -webkit-tap-highlight-color: transparent;
  min-width: 0;

  &:hover {
    transform: translateY(-1px);
    box-shadow: var(--color-card-hover-shadow);
  }

  &:active {
    transform: scale(0.98);
  }

  &--center {
    padding-top: 18px;
    padding-bottom: 16px;
    transform: translateY(-4px);

    &:hover {
      transform: translateY(-5px);
      box-shadow: var(--color-card-hover-shadow);
    }

    &:active {
      transform: translateY(-4px) scale(0.98);
    }
  }
}

/* 名次徽标：第一名点缀红 soft 底，二三名主色 soft 底 */
.ranking-page__podium-rank {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 2px;
  min-width: 26px;
  height: 22px;
  padding: 0 8px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  box-sizing: border-box;

  &--gold {
    color: var(--color-like);
    background: var(--color-like-soft);
  }

  &--silver,
  &--bronze {
    color: var(--accent);
    background: var(--accent-soft);
  }
}

.ranking-page__podium-avatar {
  width: 44px;
  height: 44px;
  border-radius: var(--radius-full);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-tag-bg);
  border: 2px solid var(--color-border);
  box-sizing: border-box;

  .ranking-page__podium-card--center & {
    width: 52px;
    height: 52px;
  }

  &--gold {
    border-color: var(--color-like-soft);
  }

  &--silver,
  &--bronze {
    border-color: var(--accent-soft);
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.ranking-page__podium-avatar-fallback {
  font-size: 16px;
  font-weight: 600;
  color: var(--color-text-secondary);
  letter-spacing: 0.02em;

  .ranking-page__podium-card--center & {
    font-size: 18px;
  }
}

.ranking-page__podium-title {
  width: 100%;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.35;
  text-align: center;
  color: var(--color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  word-break: break-word;

  .ranking-page__podium-card--center & {
    font-size: 13px;
  }
}

.ranking-page__podium-stat {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-secondary);
}

.ranking-page__podium-tag {
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-size: 10px;
  font-weight: 500;
  color: var(--accent);
  background: var(--accent-soft);
}

/* 第 4 名起：行式条目收进一张内容卡，行 hover 浅灰 */
.ranking-page__list {
  margin: 0;
  padding: 0;
  list-style: none;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.ranking-page__item + .ranking-page__item {
  border-top: 1px solid var(--color-hr);
}

.ranking-page__row {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 60px;
  padding: 10px 14px;
  text-decoration: none;
  color: inherit;
  transition: background 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover {
    background: var(--color-hover);
  }

  &:active {
    opacity: 0.8;
  }
}

.ranking-page__rank-num {
  flex-shrink: 0;
  width: 28px;
  font-size: 14px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  text-align: center;
  color: var(--color-text-muted);
}

.ranking-page__avatar {
  flex-shrink: 0;
  width: 40px;
  height: 40px;
  border-radius: var(--radius-full);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--color-tag-bg);
  border: 1px solid var(--color-border);
  box-sizing: border-box;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.ranking-page__avatar-fallback {
  font-size: 14px;
  font-weight: 600;
  color: var(--color-text-secondary);
  letter-spacing: 0.02em;
}

.ranking-page__content {
  min-width: 0;
  flex: 1;
}

.ranking-page__name {
  display: block;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--color-text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.ranking-page__meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
  margin-top: 3px;
}

.ranking-page__tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  font-size: 11px;
  font-weight: 500;
  color: var(--accent);
  background: var(--accent-soft);
}

.ranking-page__stat {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  font-size: 12px;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  color: var(--color-text-secondary);

  &--total {
    color: var(--color-text);
    font-weight: 600;
  }
}

.ranking-page__stat-divider {
  color: var(--color-text-muted);
  font-size: 10px;
}

.ranking-page__chevron {
  flex-shrink: 0;
  color: var(--color-text-muted);
  opacity: 0.6;
}

/* 骨架屏：占位灰 + 呼吸脉动 */
.ranking-page__loading {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.ranking-page__podium-skeleton {
  display: grid;
  grid-template-columns: 1fr 1.12fr 1fr;
  gap: 8px;
  align-items: end;
}

.ranking-page__podium-skeleton-card {
  height: 120px;
  border-radius: var(--radius-lg);
  background: var(--color-skeleton);
  animation: rank-pulse 1.2s ease-in-out infinite;

  &:nth-child(2) {
    height: 140px;
    animation-delay: 0.1s;
  }

  &:nth-child(3) {
    animation-delay: 0.2s;
  }
}

.ranking-page__list-skeleton {
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.ranking-page__row-skeleton {
  height: 60px;
  background: var(--color-skeleton);
  animation: rank-pulse 1.2s ease-in-out infinite;

  & + .ranking-page__row-skeleton {
    border-top: 1px solid var(--color-bg);
  }
}

@keyframes rank-pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.55;
  }
}

/* 空状态：图标 + 一句话 */
.ranking-page__empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48px 24px;
  text-align: center;
  background: var(--color-card);
  border-radius: var(--radius-lg);
  border: 1px solid var(--color-border);
}

.ranking-page__empty-icon-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 64px;
  height: 64px;
  margin-bottom: 14px;
  border-radius: var(--radius-full);
  color: var(--color-text-muted);
  background: var(--color-tag-bg);
}

.ranking-page__empty-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--color-text);
}

.ranking-page__empty-hint {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
}

/* 右上角主色胶囊按钮 */
.ranking-page__cta {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  line-height: 1;
  min-height: 34px;
  padding: 8px 16px;
  font-size: 13px;
  font-weight: 600;
  font-family: inherit;
  text-decoration: none;
  white-space: nowrap;
  color: var(--color-button);
  background: var(--accent);
  border-radius: var(--radius-full);
  box-sizing: border-box;
  transition:
    background 0.15s ease,
    transform 0.1s ease;

  &:hover {
    background: var(--accent-hover);
    color: var(--color-button);
  }

  &:active {
    transform: scale(0.97);
  }
}

@media (prefers-reduced-motion: reduce) {
  .ranking-page__podium-card,
  .ranking-page__row,
  .ranking-page__cta,
  .ranking-page__podium-skeleton-card,
  .ranking-page__row-skeleton {
    transition: none;
    animation: none;
  }
}
</style>
