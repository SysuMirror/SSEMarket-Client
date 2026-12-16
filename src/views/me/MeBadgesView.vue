<script setup lang="ts">
import type { MyBadges } from '@/api/badge/badge'
import { onMounted, ref } from 'vue'
import { fetchMyBadges, saveBadgePreferences } from '@/api/badge/badge'
import LoadingSpinner from '@/components/LoadingSpinner.vue'
import { showMsg } from '@/components/MessageBox'
import { SettingsGroup, SettingsSubpage } from '@/components/settings'
import { primeWornBadge } from '@/composables/useWornBadge'
import { useUserStore } from '@/store/userStore'

const { userInfo } = useUserStore()

const myBadges = ref<MyBadges | null>(null)
const loading = ref(true)
const saving = ref(false)
const draftWorn = ref(0)
const draftProfile = ref<number[] | null>(null)

function initDraft(state: MyBadges | null) {
  draftWorn.value = state?.wornBadgeId ?? 0
  draftProfile.value = state?.profileBadgeIds == null ? null : [...state.profileBadgeIds]
}

function badgeToWorn(state: MyBadges) {
  const badge = state.badges.find(b => b.badgeID === state.wornBadgeId)
  return badge
    ? { userID: userInfo.userID, badgeID: badge.badgeID, name: badge.name, imageURL: badge.imageURL }
    : null
}

async function loadBadges() {
  loading.value = true
  try {
    myBadges.value = await fetchMyBadges()
    initDraft(myBadges.value)
    if (myBadges.value && userInfo.userID > 0)
      primeWornBadge(userInfo.userID, badgeToWorn(myBadges.value))
  }
  finally {
    loading.value = false
  }
}

function isProfileBadgeSelected(id: number): boolean {
  if (draftProfile.value === null)
    return true
  return draftProfile.value.includes(id)
}

function toggleProfileBadge(id: number) {
  if (draftProfile.value === null) {
    draftProfile.value = (myBadges.value?.badges ?? []).map(b => b.badgeID).filter(x => x !== id)
    return
  }
  const next = new Set(draftProfile.value)
  if (next.has(id))
    next.delete(id)
  else
    next.add(id)
  draftProfile.value = [...next]
}

function selectAllProfileBadges() {
  draftProfile.value = null
}

function clearProfileBadges() {
  draftProfile.value = []
}

async function saveSelection() {
  if (saving.value)
    return
  saving.value = true
  try {
    const res = await saveBadgePreferences({
      wornBadgeId: draftWorn.value,
      profileBadgeIds: draftProfile.value,
    })
    if (!res.ok || !res.data) {
      showMsg(res.msg || '保存失败')
      return
    }
    myBadges.value = res.data
    initDraft(res.data)
    if (userInfo.userID > 0)
      primeWornBadge(userInfo.userID, badgeToWorn(res.data))
    showMsg('勋章展示已保存')
  }
  finally {
    saving.value = false
  }
}

onMounted(() => {
  void loadBadges()
})
</script>

<template>
  <SettingsSubpage title="我的勋章">
    <div v-if="loading" class="me-badges-state">
      <LoadingSpinner :size="22" />
    </div>
    <p v-else-if="!(myBadges?.badges.length)" class="me-badges-state">
      还没有获得勋章
    </p>
    <template v-else>
      <SettingsGroup title="对外展示">
        <div class="settings-panel me-badge-section">
          <div class="me-badge-section__head">
            <p class="settings-hint settings-hint--flush">
              对外只挂 1 枚，展示在帖子与评论昵称旁。
            </p>
            <button
              type="button"
              class="me-badge-reset"
              :class="{ 'me-badge-reset--active': draftWorn === 0 }"
              @click="draftWorn = 0"
            >
              不挂
            </button>
          </div>
          <div class="me-badge-grid">
            <button
              v-for="badge in myBadges?.badges ?? []"
              :key="`worn-${badge.badgeID}`"
              type="button"
              class="me-badge-item"
              :class="{ 'me-badge-item--selected': draftWorn === badge.badgeID }"
              @click="draftWorn = badge.badgeID"
            >
              <img class="me-badge-item__img" :src="badge.imageURL" :alt="badge.name" loading="lazy">
              <span class="me-badge-item__name">{{ badge.name }}</span>
              <span class="me-badge-item__check" aria-hidden="true">✓</span>
            </button>
          </div>
        </div>
      </SettingsGroup>

      <SettingsGroup title="主页勋章墙">
        <div class="settings-panel me-badge-section">
          <div class="me-badge-section__head">
            <p class="settings-hint settings-hint--flush">
              主页可多选，默认全部展示。
            </p>
            <div class="me-badge-section__bulk">
              <button
                type="button"
                class="me-badge-reset"
                :class="{ 'me-badge-reset--active': draftProfile === null }"
                @click="selectAllProfileBadges"
              >
                全部
              </button>
              <button
                type="button"
                class="me-badge-reset"
                :class="{ 'me-badge-reset--active': draftProfile !== null && draftProfile.length === 0 }"
                @click="clearProfileBadges"
              >
                不展示
              </button>
            </div>
          </div>
          <div class="me-badge-grid">
            <button
              v-for="badge in myBadges?.badges ?? []"
              :key="`profile-${badge.badgeID}`"
              type="button"
              class="me-badge-item"
              :class="{ 'me-badge-item--selected': isProfileBadgeSelected(badge.badgeID) }"
              @click="toggleProfileBadge(badge.badgeID)"
            >
              <img class="me-badge-item__img" :src="badge.imageURL" :alt="badge.name" loading="lazy">
              <span class="me-badge-item__name">{{ badge.name }}</span>
              <span class="me-badge-item__check" aria-hidden="true">✓</span>
            </button>
          </div>
        </div>
      </SettingsGroup>

      <button
        type="button"
        class="settings-form-btn settings-form-btn--primary me-badges-save"
        :disabled="saving"
        @click="saveSelection"
      >
        {{ saving ? '保存中…' : '保存展示设置' }}
      </button>
    </template>
  </SettingsSubpage>
</template>

<style scoped lang="scss">
.me-badges-state {
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 12px 0 0;
  padding: 36px 16px;
  background: var(--color-card);
  border-radius: var(--radius-lg);
  box-shadow: var(--color-card-shadow);
  color: var(--color-text-muted);
  font-size: 13px;
}

.me-badge-section__head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 12px;
}

.me-badge-section__bulk {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}

.me-badge-reset {
  flex-shrink: 0;
  padding: 3px 10px;
  border: 1px solid var(--color-border-strong);
  border-radius: 999px;
  background: var(--color-card);
  color: var(--color-text-secondary);
  font: inherit;
  font-size: 12px;
  line-height: 1.4;
  cursor: pointer;
  transition:
    color 0.15s ease,
    border-color 0.15s ease,
    background 0.15s ease;

  &--active {
    color: #fff;
    background: var(--accent);
    border-color: var(--accent);
  }
}

.me-badge-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(84px, 1fr));
  gap: 8px;
}

.me-badge-item {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 10px 4px 8px;
  border: 1px solid var(--color-border);
  border-radius: 12px;
  background: var(--color-bg);
  color: inherit;
  font: inherit;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition:
    border-color 0.15s ease,
    background 0.15s ease;

  &--selected {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  &__img {
    width: 44px;
    height: 44px;
    object-fit: contain;
  }

  &__name {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    line-height: 1.3;
    color: var(--color-text);
  }

  &__check {
    position: absolute;
    top: 5px;
    right: 5px;
    display: none;
    align-items: center;
    justify-content: center;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--accent);
    color: #fff;
    font-size: 10px;
    line-height: 1;
  }

  &--selected &__check {
    display: inline-flex;
  }
}

.me-badges-save {
  margin-top: 16px;
}
</style>
