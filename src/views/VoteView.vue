<script setup lang="ts">
import type { VoteSearchPost } from '@/api/vote/vote'
import { Icon } from '@iconify/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { checkUserVoted, searchPostsByTitle, submitVote } from '@/api/vote/vote'
import { showMsg } from '@/components/MessageBox'
import { useUserStore } from '@/store/userStore'

const route = useRoute()
const router = useRouter()
const { userInfo } = useUserStore()

const keyword = ref('')
const searchResults = ref<VoteSearchPost[]>([])
const selectedPost = ref<VoteSearchPost | null>(null)
const searching = ref(false)
const submitting = ref(false)
const alreadyVoted = ref(false)

const canVote = computed(() => !!selectedPost.value && !submitting.value)

let searchTimer: ReturnType<typeof setTimeout> | null = null
let skipSearch = false

async function doSearch() {
  const kw = keyword.value.trim()
  if (!kw) {
    searchResults.value = []
    return
  }
  searching.value = true
  try {
    searchResults.value = await searchPostsByTitle(kw, userInfo.phone)
  }
  catch (e) {
    console.error(e)
    showMsg('搜索失败')
  }
  finally {
    searching.value = false
  }
}

watch(keyword, () => {
  if (skipSearch)
    return
  if (selectedPost.value && keyword.value === selectedPost.value.title)
    return
  selectedPost.value = null
  alreadyVoted.value = false
  if (searchTimer)
    clearTimeout(searchTimer)
  searchTimer = setTimeout(doSearch, 300)
})

async function selectPost(post: VoteSearchPost) {
  selectedPost.value = post
  skipSearch = true
  keyword.value = post.title
  searchResults.value = []
  skipSearch = false
  alreadyVoted.value = await checkUserVoted(post.postID, userInfo.phone)
}

async function handleVote() {
  if (!selectedPost.value)
    return
  submitting.value = true
  try {
    const { ok, msg, voted } = await submitVote(selectedPost.value.postID, userInfo.phone)
    showMsg(msg)
    if (ok)
      alreadyVoted.value = voted
  }
  catch (e) {
    console.error(e)
    showMsg('投票失败')
  }
  finally {
    submitting.value = false
  }
}

function applyTitleFromQuery() {
  const title = (route.query.title as string)?.trim()
  if (!title)
    return
  skipSearch = true
  keyword.value = title
  skipSearch = false
  doSearch()
}

onMounted(() => {
  applyTitleFromQuery()
})
</script>

<template>
  <div class="vote-page">
    <header class="vote-page__head">
      <button type="button" class="vote-page__back" aria-label="返回" @click="router.back()">
        <Icon icon="tabler:arrow-left" width="20" height="20" />
      </button>
      <div class="vote-page__title-row">
        <Icon icon="tabler:checkbox" class="vote-page__title-icon" width="22" height="22" aria-hidden="true" />
        <h1 class="vote-page__title">
          投票
        </h1>
      </div>
      <p class="vote-page__subtitle">
        输入标题关键字搜索帖子，选中后投票（每帖仅可投一票）
      </p>
    </header>

    <div class="vote-page__search">
      <input
        v-model="keyword"
        type="search"
        class="vote-page__input"
        placeholder="输入标题关键字…"
        autocomplete="off"
      >
      <p v-if="searching" class="vote-page__hint">
        搜索中…
      </p>
    </div>

    <!-- 搜索结果：行式条目卡 -->
    <ul v-if="searchResults.length > 0 && !selectedPost" class="vote-page__results">
      <li
        v-for="post in searchResults"
        :key="post.postID"
        class="vote-page__result-item"
        @click="selectPost(post)"
      >
        <span class="vote-page__result-title">{{ post.title }}</span>
        <span class="vote-page__result-meta">{{ post.partition }} · {{ post.voteCount }} 票</span>
      </li>
    </ul>

    <div v-if="selectedPost" class="vote-page__selected">
      <p class="vote-page__selected-label">
        已选帖子
      </p>
      <p class="vote-page__selected-title">
        {{ selectedPost.title }}
      </p>
      <p v-if="alreadyVoted" class="vote-page__voted-tip">
        您已为该帖投过票
      </p>
      <button
        type="button"
        class="vote-page__submit"
        :disabled="!canVote"
        @click="handleVote"
      >
        {{ submitting ? '提交中…' : alreadyVoted ? '已投票' : '确认投票' }}
      </button>
    </div>

    <RouterLink to="/ranking" class="vote-page__link-rank">
      查看排行榜 →
    </RouterLink>
  </div>
</template>

<style scoped lang="scss">
.vote-page {
  width: 100%;
  max-width: 720px;
  margin: 0 auto;
  padding: 12px 2px 24px;
  box-sizing: border-box;
  color: var(--color-text);
}

.vote-page__head {
  position: relative;
  margin-bottom: 14px;
}

/* 返回：圆形幽灵按钮 */
.vote-page__back {
  position: absolute;
  left: -6px;
  top: -2px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  margin: 0;
  padding: 0;
  border: none;
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  border-radius: var(--radius-full);
  transition:
    color 0.15s ease,
    background 0.15s ease;

  &:hover {
    color: var(--color-text);
    background: var(--color-hover);
  }
}

.vote-page__title-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.vote-page__title-icon {
  color: var(--accent);
}

.vote-page__title {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.vote-page__subtitle {
  margin: 6px 0 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--color-text-secondary);
}

/* 输入框：浅灰底无边框，聚焦亮起主色描边 */
.vote-page__input {
  width: 100%;
  min-height: 40px;
  padding: 10px 14px;
  font-size: 14px;
  border: none;
  border-radius: var(--radius-md);
  background: var(--color-tag-bg);
  color: var(--color-text);
  box-sizing: border-box;
  transition:
    background 0.15s ease,
    box-shadow 0.15s ease;

  &::placeholder {
    color: var(--color-text-muted);
  }

  &:focus {
    outline: none;
    background: var(--color-card);
    box-shadow: 0 0 0 1.5px var(--accent);
  }
}

.vote-page__hint {
  margin: 8px 0 0;
  font-size: 13px;
  color: var(--color-text-secondary);
}

/* 结果列表：内容卡 + 行 hover */
.vote-page__results {
  list-style: none;
  margin: 12px 0 0;
  padding: 0;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  overflow: hidden;
}

.vote-page__result-item {
  display: block;
  padding: 12px 14px;
  cursor: pointer;
  transition: background 0.15s ease;

  & + .vote-page__result-item {
    border-top: 1px solid var(--color-hr);
  }

  &:hover {
    background: var(--color-hover);
  }
}

.vote-page__result-title {
  display: block;
  font-size: 14px;
  font-weight: 500;
  color: var(--color-text);
}

.vote-page__result-meta {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  color: var(--color-text-secondary);
}

/* 已选块：主色 soft 底 */
.vote-page__selected {
  margin-top: 14px;
  padding: 14px 16px;
  border-radius: var(--radius-lg);
  background: var(--accent-soft);
}

.vote-page__selected-label {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-secondary);
}

.vote-page__selected-title {
  margin: 6px 0 12px;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--color-text);
}

.vote-page__voted-tip {
  margin: 0 0 10px;
  font-size: 13px;
  color: var(--color-warning);
}

.vote-page__submit {
  width: 100%;
  min-height: 40px;
  margin: 0;
  padding: 10px;
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  color: var(--color-button);
  background: var(--color-primary);
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  transition:
    background 0.15s ease,
    transform 0.1s ease;

  &:hover:not(:disabled) {
    background: var(--accent-hover);
    color: var(--color-button);
  }

  &:active:not(:disabled) {
    transform: scale(0.97);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.vote-page__link-rank {
  display: inline-block;
  margin-top: 18px;
  font-size: 14px;
  font-weight: 500;
  color: var(--accent);
  text-decoration: none;

  &:hover {
    color: var(--accent-hover);
    text-decoration: underline;
  }
}
</style>
