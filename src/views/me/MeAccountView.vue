<script setup lang="ts">
import type { AllInfo } from '@/api/info/getInfo'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { getSelfAllInfo, normalizeAllInfo } from '@/api/info/getInfo'
import { setCustomTitle, updateUserInfo, uploadAvatar } from '@/api/info/updateInfo'
import { showMsg } from '@/components/MessageBox'
import { SettingsExpander, SettingsGroup, SettingsHero, SettingsInput, SettingsSubpage, SettingsToggle } from '@/components/settings'
import { useUserStore } from '@/store/userStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { levelClassHandler, levelExpHandler, titleNameHandler } from '@/utils/level'

const route = useRoute()
const { userInfo } = useUserStore()

const allInfo = ref<AllInfo>({
  avatarURL: '',
  ban: '',
  email: '',
  emailpush: false,
  intro: '',
  name: '',
  phone: '',
  punishnum: 0,
  score: 0,
  customTitle: '',
  userID: 0,
  hideProfilePosts: false,
})

const defaultAvatar = defaultAvatarFor(userInfo.userID)
const avatarSrc = ref(defaultAvatar)
const avatarUploading = ref(false)
const hidePostsSyncing = ref(false)

const titleOpen = ref(false)
const titleDraft = ref('')
const userNameOpen = ref(false)
const userNameDraft = ref('')
const userIntroOpen = ref(false)
const userIntroDraft = ref('')

const score = computed(() => allInfo.value.score ?? 0)
const expTarget = computed(() => {
  const n = Number.parseInt(levelExpHandler(score.value), 10)
  return Number.isFinite(n) && n > 0 ? n : 1
})
const expPercent = computed(() =>
  Math.min(100, Math.round((score.value / expTarget.value) * 1000) / 10),
)
const levelLabel = computed(() =>
  titleNameHandler(score.value, allInfo.value.customTitle, allInfo.value.name),
)
const levelClass = computed(() => levelClassHandler(score.value))
const nextLevelLabel = computed(() =>
  titleNameHandler(Number.parseInt(levelExpHandler(score.value), 10), allInfo.value.customTitle, allInfo.value.name),
)
const canCustomizeTitle = computed(() => score.value >= 5000)

watch(
  () => allInfo.value.avatarURL,
  (u) => {
    avatarSrc.value = (u && u.trim()) ? u : defaultAvatar
  },
  { immediate: true },
)

function onAvatarError() {
  if (avatarSrc.value !== defaultAvatar)
    avatarSrc.value = defaultAvatar
}

async function loadSelfInfo() {
  if (userInfo.userID <= 0)
    return
  try {
    const info = normalizeAllInfo(await getSelfAllInfo(userInfo.userID))
    allInfo.value = info
    if (route.query.focus === 'name') {
      userNameOpen.value = true
      userNameDraft.value = info.name
    }
  }
  catch (e) {
    console.error(e)
  }
}

async function persistUserInfoToServer(): Promise<void> {
  if (/^\s+|\s+$/.test(allInfo.value.name)) {
    showMsg('用户名不能以空格作为开头或者结尾')
    throw new Error('name')
  }
  const res = await updateUserInfo(
    allInfo.value.avatarURL,
    allInfo.value.intro,
    allInfo.value.name,
    allInfo.value.userID,
    !!allInfo.value.hideProfilePosts,
  )
  if (res == null) {
    showMsg('网络异常，保存失败')
    throw new Error('api')
  }
  if (res.msg)
    showMsg(res.msg)
}

async function onUploadAvatar(e: Event) {
  const el = e.target as HTMLInputElement
  if (avatarUploading.value)
    return
  try {
    const file = el.files?.[0]
    if (!file)
      return
    avatarUploading.value = true
    const res = await uploadAvatar(file)
    if (!res?.data?.avatar_url)
      throw new Error('头像上传返回异常')
    allInfo.value.avatarURL = res.data.avatar_url
    try {
      await persistUserInfoToServer()
    }
    catch {
      showMsg('头像已上传，但资料未同步：请检查用户名后重试')
    }
  }
  catch (err) {
    console.error(err)
    showMsg('失败了:-(')
  }
  finally {
    avatarUploading.value = false
    if (el)
      el.value = ''
  }
}

function onEditProfile() {
  if (!userNameOpen.value)
    userNameDraft.value = allInfo.value.name
  userNameOpen.value = true
}

function onTitleOpenChange(open: boolean) {
  if (open)
    titleDraft.value = allInfo.value.customTitle ?? ''
}

async function saveTitle() {
  const t = titleDraft.value.trim()
  if (!t || [...t].length > 12) {
    showMsg('称号需为 1~12 个字符')
    return
  }
  const res = await setCustomTitle(t)
  if (res?.code === 200) {
    allInfo.value.customTitle = t
    titleOpen.value = false
    showMsg('称号已更新')
  }
  else {
    showMsg(res?.msg || '保存失败')
  }
}

function onUserNameOpenChange(open: boolean) {
  if (open)
    userNameDraft.value = allInfo.value.name ?? ''
}

async function saveUserName() {
  allInfo.value.name = userNameDraft.value
  try {
    await persistUserInfoToServer()
    userNameOpen.value = false
  }
  catch {
    // 错误已在 persist 内提示
  }
}

function onUserIntroOpenChange(open: boolean) {
  if (open)
    userIntroDraft.value = allInfo.value.intro ?? ''
}

async function saveUserIntro() {
  allInfo.value.intro = userIntroDraft.value
  try {
    await persistUserInfoToServer()
    userIntroOpen.value = false
  }
  catch {
    // 错误已在 persist 内提示
  }
}

async function reloadSettingsFromServer() {
  const info = normalizeAllInfo(await getSelfAllInfo(userInfo.userID))
  allInfo.value = info
}

async function toggleHideProfile(value: boolean) {
  if (hidePostsSyncing.value)
    return
  const prev = !!allInfo.value.hideProfilePosts
  allInfo.value.hideProfilePosts = value
  hidePostsSyncing.value = true
  try {
    await persistUserInfoToServer()
    await reloadSettingsFromServer()
  }
  catch {
    allInfo.value.hideProfilePosts = prev
    await reloadSettingsFromServer()
    showMsg('同步失败，已恢复原设置')
  }
  finally {
    hidePostsSyncing.value = false
  }
}

onMounted(() => {
  void loadSelfInfo()
})
</script>

<template>
  <SettingsSubpage title="账号资料">
    <SettingsHero
      :avatar-src="avatarSrc"
      :name="allInfo.name"
      :uid="allInfo.userID"
      :phone="allInfo.phone"
      :level-label="levelLabel"
      :level-class="levelClass"
      :exp-percent="expPercent"
      :score="score"
      :exp-target="expTarget"
      :next-level-label="nextLevelLabel"
      :coins="allInfo.coins"
      :uploading="avatarUploading"
      @upload-avatar="onUploadAvatar"
      @avatar-error="onAvatarError"
      @edit-profile="onEditProfile"
    />

    <SettingsGroup title="账号资料">
      <SettingsExpander
        v-if="canCustomizeTitle"
        :open="titleOpen"
        label="称号"
        :value="allInfo.customTitle"
        @update:open="(open) => { onTitleOpenChange(open); titleOpen = open }"
      >
        <SettingsInput
          v-model="titleDraft"
          label="称号"
          placeholder="1~12 个字符"
          autocomplete="off"
        />
        <button type="button" class="settings-form-btn settings-form-btn--primary" @click="saveTitle">
          保存
        </button>
      </SettingsExpander>

      <SettingsExpander
        :open="userNameOpen"
        label="用户名"
        :value="allInfo.name"
        @update:open="(open) => { onUserNameOpenChange(open); userNameOpen = open }"
      >
        <SettingsInput
          v-model="userNameDraft"
          label="用户名"
          placeholder="展示名称"
          autocomplete="nickname"
        />
        <button type="button" class="settings-form-btn settings-form-btn--primary" @click="saveUserName">
          保存
        </button>
      </SettingsExpander>

      <SettingsExpander
        :open="userIntroOpen"
        label="个人简介"
        :value="allInfo.intro"
        @update:open="(open) => { onUserIntroOpenChange(open); userIntroOpen = open }"
      >
        <SettingsInput
          v-model="userIntroDraft"
          label="个人简介"
          placeholder="一句话介绍自己"
          autocomplete="off"
        />
        <button type="button" class="settings-form-btn settings-form-btn--primary" @click="saveUserIntro">
          保存
        </button>
      </SettingsExpander>

      <SettingsToggle
        :model-value="!!allInfo.hideProfilePosts"
        :disabled="hidePostsSyncing"
        title="在个人主页隐藏发帖"
        hint="开启后仅本人可见历史发帖"
        @update:model-value="toggleHideProfile"
      />
    </SettingsGroup>
  </SettingsSubpage>
</template>
