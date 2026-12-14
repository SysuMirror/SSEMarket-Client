<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { ref } from 'vue'
import { useRouter } from 'vue-router'
import { createRatingCategory } from '@/api/rating'
import { showMsg } from '@/components/MessageBox'

defineOptions({ name: 'RatingCategoryCreateView' })

const router = useRouter()
const name = ref('')
const description = ref('')
const syncFeedPost = ref(true)
const submitting = ref(false)

async function submit() {
  const n = name.value.trim()
  if (!n) {
    showMsg('请输入分区名称')
    return
  }
  submitting.value = true
  const cat = await createRatingCategory(n, description.value.trim(), syncFeedPost.value)
  submitting.value = false
  if (!cat) {
    showMsg('创建失败，名称可能已存在')
    return
  }
  showMsg(syncFeedPost.value ? '分区已创建，并已同步发帖到主页' : '分区已创建')
  router.replace({ path: '/rating', query: { category: String(cat.categoryID) } })
}
</script>

<template>
  <div class="rating-cat-create">
    <header class="rating-cat-create__head">
      <button type="button" class="rating-cat-create__back" aria-label="返回" @click="router.back()">
        <Icon icon="tabler:arrow-left" width="18" height="18" />
      </button>
      <h1>创建打分分区</h1>
    </header>

    <section class="rating-cat-create__card">
      <label class="rating-cat-create__field">
        <span>分区名称</span>
        <input v-model="name" type="text" maxlength="30" placeholder="如：食堂餐饮、高数课程">
      </label>
      <label class="rating-cat-create__field">
        <span>简介（可选）</span>
        <input v-model="description" type="text" maxlength="200" placeholder="简要说明该分区收录哪些评分">
      </label>

      <div class="rating-cat-create__sync">
        <button
          type="button"
          class="rating-cat-create__sync-btn"
          :class="{ 'rating-cat-create__sync-btn--on': syncFeedPost }"
          :aria-pressed="syncFeedPost"
          @click="syncFeedPost = !syncFeedPost"
        >
          <Icon :icon="syncFeedPost ? 'tabler:check' : 'tabler:square'" width="16" height="16" aria-hidden="true" />
          同步发帖到主页
        </button>
        <p class="rating-cat-create__sync-hint">
          开启后将以「新增分区-名称」为题在主页发帖，正文含打分专区链接；关闭则仅创建分区。
        </p>
      </div>

      <p class="rating-cat-create__hint">
        创建后可在该分区下发布评分帖；搜索分区名可找到该分区全部内容。
      </p>
    </section>

    <button type="button" class="rating-cat-create__submit" :disabled="submitting" @click="submit">
      {{ submitting ? '创建中…' : '创建分区' }}
    </button>
  </div>
</template>

<style scoped lang="scss">
.rating-cat-create {
  max-width: 720px;
  margin: 0 auto;
  padding: 10px 12px 24px;
}

/* 页头：幽灵圆形返回钮 + 页面标题 */
.rating-cat-create__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;

  h1 {
    margin: 0;
    font-size: 20px;
    font-weight: 800;
    color: var(--color-text);
  }
}

.rating-cat-create__back {
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  border: none;
  border-radius: var(--radius-full);
  background: transparent;
  color: var(--color-text-secondary);
  cursor: pointer;
  transition: background 0.15s ease, color 0.15s ease;

  &:hover {
    background: var(--color-hover);
    color: var(--color-text);
  }
}

/* 通用内容卡 */
.rating-cat-create__card {
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-lg);
  background: var(--color-card);
}

/* 胶囊输入：标签灰底、无边框，聚焦主色描边 */
.rating-cat-create__field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-bottom: 12px;

  span {
    font-size: 12px;
    font-weight: 600;
    color: var(--color-text-secondary);
  }

  input {
    padding: 10px 14px;
    border: none;
    border-radius: var(--radius-md);
    background: var(--color-tag-bg);
    color: var(--color-text);
    font-size: 14px;
    font-family: inherit;
    transition: box-shadow 0.15s ease, background 0.15s ease;

    &::placeholder {
      color: var(--color-text-muted);
    }

    &:focus {
      outline: none;
      background: var(--color-card);
      box-shadow: 0 0 0 1.5px var(--accent);
    }
  }
}

.rating-cat-create__sync {
  margin-bottom: 10px;
}

/* 同步开关：主色软底胶囊表激活态 */
.rating-cat-create__sync-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 34px;
  padding: 0 14px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-tag-bg);
  font-size: 13px;
  font-weight: 600;
  color: var(--color-text-secondary);
  cursor: pointer;
  white-space: nowrap;
  transition: background 0.15s ease, color 0.15s ease;

  &--on {
    background: var(--accent-soft);
    color: var(--accent);
  }
}

.rating-cat-create__sync-hint {
  margin: 6px 0 0;
  font-size: 12px;
  line-height: 1.45;
  color: var(--color-text-muted);
}

.rating-cat-create__hint {
  margin: 0;
  font-size: 12px;
  color: var(--color-text-muted);
  line-height: 1.45;
}

/* 主色主按钮 */
.rating-cat-create__submit {
  width: 100%;
  margin-top: 12px;
  padding: 11px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--color-primary);
  color: var(--color-button, #fff);
  font-size: 15px;
  font-weight: 700;
  cursor: pointer;
  transition: background 0.15s ease, opacity 0.15s ease;

  &:hover:not(:disabled) {
    background: var(--accent-hover);
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}
</style>
