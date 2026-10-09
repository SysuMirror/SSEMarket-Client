<script setup lang="ts">
import { Icon } from '@iconify/vue'
import { useRouter } from 'vue-router'
import { CONTENT_PARTITIONS } from '@/constants/partitions'

const router = useRouter()
const partitions = CONTENT_PARTITIONS

function sendPartition(p: string) {
  router.push(`/partition/${encodeURIComponent(p)}`)
}
</script>

<template>
  <div class="picker">
    <h2 class="picker__title">
      选择分区
    </h2>
    <div class="picker__grid">
      <article
        v-for="p in partitions"
        :key="p.key"
        class="picker-card"
      >
        <div class="picker-card__media">
          <Icon
            :icon="p.icon"
            class="picker-card__icon"
            width="30"
            height="30"
            aria-hidden="true"
          />
        </div>
        <div class="picker-card__body">
          <h3 class="picker-card__name">
            {{ p.name }}
          </h3>
          <p class="picker-card__desc">
            {{ p.description }}
          </p>
          <button
            type="button"
            class="picker-card__btn"
            @click="sendPartition(p.name)"
          >
            进入分区
          </button>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped lang="scss">
.picker {
  width: 100%;
  max-width: 840px;
  margin: 0 auto;
  padding: 6px 2px 16px;
  box-sizing: border-box;
  color: var(--color-text);
}

.picker__title {
  margin: 0 0 12px;
  font-size: 20px;
  font-weight: 800;
  color: var(--color-text);
}

.picker__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  width: 100%;
}

@media screen and (min-width: 520px) {
  .picker__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}

@media screen and (min-width: 840px) {
  .picker__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

/* 分区卡：可点按的列表卡，hover 才浮起 */
.picker-card {
  display: flex;
  flex-direction: column;
  min-width: 0;
  border-radius: var(--radius-lg);
  overflow: hidden;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;

  &:hover {
    transform: translateY(-1px);
    box-shadow: var(--color-card-hover-shadow);
  }
}

/* 图标区：统一主色 soft 底，不再按分区五彩 */
.picker-card__media {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  aspect-ratio: 5 / 3;
  max-height: 88px;
  background: var(--accent-soft);
}

.picker-card__icon {
  flex-shrink: 0;
  color: var(--accent);
}

.picker-card__body {
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}

.picker-card__name {
  margin: 0 0 4px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--color-text);
}

.picker-card__desc {
  margin: 0 0 10px;
  font-size: 12px;
  line-height: 1.4;
  color: var(--color-text-secondary);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  flex: 1;
}

.picker-card__btn {
  align-self: flex-start;
  margin-top: auto;
  min-height: 30px;
  margin-bottom: 0;
  padding: 5px 14px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.2;
  color: var(--color-button);
  background: var(--accent);
  border: none;
  border-radius: var(--radius-full);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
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
</style>
