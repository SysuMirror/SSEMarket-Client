<script setup lang="ts">
import type { AllInfo } from '@/api/info/getInfo'
import type { RecommendationMode, RecommendationSettings } from '@/api/recommendation'
import type { ColorMode } from '@/composables/useColorMode'
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { useRouter } from 'vue-router'
import { getSelfAllInfo, isEmailNotificationBlocked, normalizeAllInfo } from '@/api/info/getInfo'
import { setCustomTitle, updateEmailPush, updateUserInfo, uploadAvatar } from '@/api/info/updateInfo'
import { changeEmail } from '@/api/LoginAndRegister/changeEmail'
import { updatePassword } from '@/api/LoginAndRegister/forgetPwd'
import { sendCode } from '@/api/LoginAndRegister/utils'
import { getRecommendationSettings, setRecommendationMode } from '@/api/recommendation'
import { ssoBindStart, ssoLogout, ssoStatus, ssoUnbind } from '@/api/sso/sso'
import ApiTokenPanel from '@/components/ApiTokenPanel.vue'
import { confirmDialog } from '@/components/ConfirmDialog'
import { showMsg } from '@/components/MessageBox'
import { SettingsExpander, SettingsGroup, SettingsHero, SettingsInput, SettingsRow, SettingsToggle } from '@/components/settings'
import FrontendStylePicker from '@/components/settings/FrontendStylePicker.vue'
import SkinSettings from '@/components/skin/SkinSettings.vue'
import { useBlockedUsers } from '@/composables/useBlockedUsers'
import { colorMode, setColorMode } from '@/composables/useColorMode'
import { resolveAppDownload, triggerAppDownload } from '@/config/appDownload'
import { useNewPostsStore } from '@/store/newPostsStore'
import { useUserStore } from '@/store/userStore'
import { useXiaoqiuLauncherStore } from '@/store/xiaoqiuLauncherStore'
import { defaultAvatarFor } from '@/utils/defaultAvatar'
import { switchFrontendPackage } from '@/utils/frontendPackage'
import { levelClassHandler, levelExpHandler, levelNameHandler, titleNameHandler } from '@/utils/level'

const router = useRouter()
const colorModeOptions: Array<{ value: ColorMode, label: string }> = [
  { value: 'light', label: '浅色' },
  { value: 'dark', label: '深色' },
  { value: 'auto', label: '跟随系统' },
]
const { setRecommendationModeEnabled } = useNewPostsStore()
const { blocked, unblockUser } = useBlockedUsers()
const { userInfo, setToken, setRefreshToken, setUserInfo } = useUserStore()
const {
  desktopEnabled: desktopLauncherEnabled,
  mobileEnabled: mobileLauncherEnabled,
  setDesktopEnabled: setDesktopLauncherEnabled,
  setMobileEnabled: setMobileLauncherEnabled,
} = useXiaoqiuLauncherStore()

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
const settingsAvatarSrc = ref(defaultAvatar)

const isPushDisabled = ref(false)
const hidePostsSyncing = ref(false)
const loggingOut = ref(false)

// 推荐流设置
const recSettings = ref<RecommendationSettings | null>(null)
const recSaving = ref(false)
const recHint = computed(() => {
  const s = recSettings.value
  if (!s)
    return '正在读取推荐设置…'
  if (!s.available)
    return '兴趣画像还在构建中，暂时按时间排序；构建完成后自动生效。'
  if (s.effective === 'recommend')
    return '当前：为你推荐（按浏览、点赞、评论等兴趣排序，优先展示没看过的帖子）。'
  if (s.mode === 'off')
    return '当前：按时间排序（你已关闭个性化推荐）。'
  if (s.mode === 'auto' && s.grayMatched)
    return '当前：按时间排序（已在灰度范围内，但尚未开启）。'
  return '当前：按时间排序（默认）。开启后按你的兴趣推荐。'
})

async function loadRecommendationSettings() {
  recSettings.value = await getRecommendationSettings()
  if (recSettings.value)
    setRecommendationModeEnabled(recSettings.value.effective === 'recommend' || recSettings.value.mode === 'on')
}

async function chooseRecMode(mode: RecommendationMode) {
  if (recSaving.value || recSettings.value?.mode === mode)
    return
  recSaving.value = true
  try {
    const next = await setRecommendationMode(mode)
    if (next) {
      recSettings.value = next
      setRecommendationModeEnabled(next.effective === 'recommend' || next.mode === 'on')
    }
    else {
      showMsg('保存推荐设置失败')
    }
  }
  finally {
    recSaving.value = false
  }
}

const titleOpen = ref(false)
const titleDraft = ref('')
const canCustomizeTitle = computed(() => (allInfo.value?.score ?? 0) >= 5000)

function onTitleOpenChange(open: boolean) {
  if (open)
    titleDraft.value = allInfo.value?.customTitle ?? ''
}

async function saveTitle() {
  if (!allInfo.value)
    return
  const title = titleDraft.value.trim()
  if (!title || [...title].length > 12) {
    showMsg('称号需为 1~12 个字符')
    return
  }
  const res = await setCustomTitle(title)
  if (res?.code === 200) {
    allInfo.value.customTitle = title
    titleOpen.value = false
    showMsg('称号已更新')
  }
  else {
    showMsg(res?.msg || '保存失败')
  }
}

function openMyBadges() {
  if (allInfo.value.userID > 0)
    void router.push({ name: 'UserProfile', params: { id: String(allInfo.value.userID) } })
}

function handleDownloadApp() {
  const target = resolveAppDownload()
  if (!target.supported) {
    showMsg(`暂未提供 ${target.label} 版 App，请继续使用网页版`, 'warning')
    return
  }
  if (!target.url) {
    showMsg('App 正在开发中，敬请期待')
    return
  }
  triggerAppDownload(target.url)
}

// 各 expander 独立 open 状态(可同时展开,不强制手风琴)
const userNameOpen = ref(false)
const userIntroOpen = ref(false)
const passwordOpen = ref(false)
const patOpen = ref(false)
const ssoOpen = ref(false)
const emailOpen = ref(false)

// SSO 绑定状态
const ssoBound = ref(false)
const ssoBoundUsername = ref('')
const ssoBoundAt = ref('')
const ssoUnbindPassword = ref('')
const ssoBusy = ref(false)

// 表单本地草稿(展开时初始化,保存时写回 allInfo)
const passwordForm = ref({ vcode: '', password1: '', password2: '' })
const emailForm = ref({ newEmail: '', vcode: '' })
let changingEmail = false
const userNameDraft = ref('')
const userIntroDraft = ref('')

const accountGroupRef = useTemplateRef<HTMLElement>('accountGroup')

const expTarget = computed(() => {
  const s = allInfo.value?.score ?? 0
  const n = Number.parseInt(levelExpHandler(s), 10)
  return Number.isFinite(n) && n > 0 ? n : 1
})

const expPercent = computed(() => {
  const s = allInfo.value?.score ?? 0
  return Math.min(100, Math.round((s / expTarget.value) * 1000) / 10)
})

const nextLevelLabel = computed(() => {
  const s = allInfo.value?.score ?? 0
  return levelNameHandler(Number.parseInt(levelExpHandler(s), 10))
})

watch(
  () => allInfo.value?.avatarURL,
  (u) => {
    settingsAvatarSrc.value = (u && u.trim()) ? u : defaultAvatar
  },
  { immediate: true },
)

/** 从服务端拉取设置并同步开关状态(避免本地状态与 DB 不一致) */
async function reloadSettingsFromServer() {
  if (userInfo.userID <= 0)
    return
  const info = normalizeAllInfo(await getSelfAllInfo(userInfo.userID))
  allInfo.value = info
  isPushDisabled.value = isEmailNotificationBlocked(
    info.emailNotificationBlocked ?? info.emailpush,
  )
}

// userStore 可能晚于设置页挂载才完成水合；ID 从 0 变为真实值时必须重新拉取，
// 否则 score 会一直是 0，满级自定义称号入口也不会出现。
watch(() => userInfo.userID, (id) => {
  if (id > 0)
    void reloadSettingsFromServer()
}, { immediate: true })

/** 将当前 allInfo 同步到服务器(头像 / 隐藏发帖开关会即时调用) */
async function persistUserInfoToServer(): Promise<void> {
  if (!allInfo.value)
    throw new Error('no info')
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
  try {
    if (!allInfo.value)
      return
    const file = el.files?.[0]
    if (!file)
      return
    const res = await uploadAvatar(file)
    allInfo.value.avatarURL = res.data.avatar_url
    try {
      await persistUserInfoToServer()
    }
    catch {
      showMsg('头像已上传，但资料未同步：请检查用户名后点「保存资料」')
    }
  }
  catch (e) {
    console.error(e)
    showMsg('失败了:-(')
  }
  finally {
    if (el)
      el.value = ''
  }
}

function onAvatarError() {
  if (settingsAvatarSrc.value !== defaultAvatar)
    settingsAvatarSrc.value = defaultAvatar
}

function onEditProfile() {
  // 滚动到「账号资料」分组并展开「用户名」表单
  userNameOpen.value = true
  userNameDraft.value = allInfo.value?.name ?? ''
  nextTick(() => {
    accountGroupRef.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

function onUserNameOpenChange(open: boolean) {
  if (open)
    userNameDraft.value = allInfo.value?.name ?? ''
}

async function saveUserName() {
  if (!allInfo.value)
    return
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
    userIntroDraft.value = allInfo.value?.intro ?? ''
}

async function saveUserIntro() {
  if (!allInfo.value)
    return
  allInfo.value.intro = userIntroDraft.value
  try {
    await persistUserInfoToServer()
    userIntroOpen.value = false
  }
  catch {
    // 错误已在 persist 内提示
  }
}

async function toggleHideProfile(value: boolean) {
  if (!allInfo.value || hidePostsSyncing.value)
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

async function togglePush() {
  try {
    if (!allInfo.value)
      return
    await updateEmailPush(allInfo.value.userID)
    await reloadSettingsFromServer()
    showMsg(
      isPushDisabled.value
        ? '已禁用邮箱推送，将不再接收系统邮件'
        : '已允许邮箱推送，将恢复接收系统邮件',
    )
  }
  catch (e) {
    console.error(e)
    showMsg('失败了')
  }
}

async function sendPasswordCode() {
  try {
    if (!allInfo.value)
      return
    const data = await sendCode(allInfo.value.email, 1)
    if (!data)
      return
    showMsg('验证码发过去啦')
  }
  catch (e) {
    showMsg('发送验证码失败')
    console.error(e)
  }
}

async function resetPassword() {
  if (passwordForm.value.password1 === '' || passwordForm.value.password2 === '') {
    showMsg('密码不能为空')
    return
  }
  if (passwordForm.value.password1 !== passwordForm.value.password2) {
    showMsg('两次密码不一致')
    return
  }
  try {
    const res = await updatePassword(
      allInfo.value.email,
      passwordForm.value.password1,
      passwordForm.value.password2,
      passwordForm.value.vcode,
    )
    showMsg(res.msg)
    passwordForm.value = { vcode: '', password1: '', password2: '' }
    passwordOpen.value = false
  }
  catch (e) {
    showMsg('更新密码失败')
    console.error(e)
  }
}

function validateNewEmail(email: string): boolean {
  const trimmed = email.trim()
  if (trimmed === '') {
    showMsg('请输入新邮箱')
    return false
  }
  if (trimmed.length > 255) {
    showMsg('邮箱长度不能超过255个字符')
    return false
  }
  const at = trimmed.indexOf('@')
  if (at <= 0 || at !== trimmed.lastIndexOf('@') || at === trimmed.length - 1) {
    showMsg('邮箱格式不正确')
    return false
  }
  return true
}

async function sendEmailCode() {
  try {
    if (!validateNewEmail(emailForm.value.newEmail))
      return
    const email = emailForm.value.newEmail.trim()
    const data = await sendCode(email, 0)
    if (!data)
      return
    showMsg('验证码发过去啦')
  }
  catch (e) {
    showMsg('发送验证码失败')
    console.error(e)
  }
}

async function resetEmail() {
  if (changingEmail)
    return
  if (!validateNewEmail(emailForm.value.newEmail))
    return
  if (emailForm.value.vcode === '') {
    showMsg('请输入验证码')
    return
  }
  const email = emailForm.value.newEmail.trim()
  if (email.toLowerCase() === userInfo.email.trim().toLowerCase()) {
    showMsg('新邮箱不能与当前邮箱相同')
    return
  }
  changingEmail = true
  try {
    const res = await changeEmail(email, emailForm.value.vcode)
    if (!res)
      return
    showMsg(`${res.msg || '邮箱修改成功'}，请重新登录`)
    setToken('')
    setRefreshToken('')
    setUserInfo({
      userID: 0,
      name: '',
      avatarURL: '',
      phone: '',
      email: '',
      identity: '',
      coins: 0,
    })
    emailForm.value = { newEmail: '', vcode: '' }
    emailOpen.value = false
    router.push('/auth/login')
  }
  catch (e) {
    showMsg('更新邮箱失败')
    console.error(e)
  }
  finally {
    changingEmail = false
  }
}

async function logout() {
  if (loggingOut.value)
    return
  if (!await confirmDialog({ message: '确定要退出登录吗？', confirmText: '退出登录', danger: true }))
    return
  loggingOut.value = true
  try {
    // 必须先吊销 UniSSO 共享会话，否则刷新后会被静默 SSO 自动登录。
    await ssoLogout()
  }
  finally {
    localStorage.removeItem('userInfo')
    localStorage.removeItem('token')
    localStorage.removeItem('email')
    localStorage.removeItem('password')
    localStorage.removeItem('rememberMe')
    setToken('')
    setRefreshToken('')
    setUserInfo({
      userID: 0,
      name: '',
      avatarURL: '',
      phone: '',
      email: '',
      identity: '',
      coins: 0,
    })
    await router.replace('/auth/login')
    window.location.reload()
  }
}

async function loadSsoStatus() {
  const status = await ssoStatus()
  if (!status) {
    ssoBound.value = false
    ssoBoundUsername.value = ''
    ssoBoundAt.value = ''
    return
  }
  ssoBound.value = !!status.bound
  ssoBoundUsername.value = status.sso_username ?? ''
  ssoBoundAt.value = status.bound_at ?? ''
}

async function startSsoBind() {
  if (ssoBusy.value)
    return
  ssoBusy.value = true
  try {
    const url = await ssoBindStart()
    if (!url) {
      showMsg('SSO 服务暂不可用')
      return
    }
    window.location.href = url
  }
  finally {
    ssoBusy.value = false
  }
}

async function confirmUnbindSso() {
  if (ssoBusy.value)
    return
  const password = ssoUnbindPassword.value.trim()
  if (!password) {
    showMsg('请输入登录密码以确认解绑')
    return
  }
  ssoBusy.value = true
  try {
    const ok = await ssoUnbind(password)
    if (!ok) {
      showMsg('密码错误或解绑失败')
      return
    }
    ssoUnbindPassword.value = ''
    await loadSsoStatus()
    showMsg('已解绑 SSO')
  }
  finally {
    ssoBusy.value = false
  }
}

onMounted(() => {
  void reloadSettingsFromServer()
  void loadSsoStatus()
  void loadRecommendationSettings()
})
</script>

<template>
  <div class="options-page">
    <SettingsHero
      :avatar-src="settingsAvatarSrc"
      :name="allInfo.name"
      :uid="allInfo.userID"
      :phone="allInfo.phone"
      :level-label="titleNameHandler(allInfo.score || 0, allInfo.customTitle, allInfo.name)"
      :level-class="levelClassHandler(allInfo.score || 0)"
      :exp-percent="expPercent"
      :score="allInfo.score ?? 0"
      :exp-target="expTarget"
      :next-level-label="nextLevelLabel"
      @upload-avatar="onUploadAvatar"
      @avatar-error="onAvatarError"
      @edit-profile="onEditProfile"
    />

    <SettingsGroup title="下载 App">
      <SettingsRow
        label="软工集市 App 预览版"
        hint="Android / Windows / Linux，自动匹配当前设备"
        clickable
        @click="handleDownloadApp"
      />
    </SettingsGroup>

    <SettingsGroup title="我的勋章">
      <SettingsRow
        label="勋章墙"
        hint="查看已获得的勋章，选择对外挂载的 1 枚与主页展示范围"
        clickable
        @click="openMyBadges"
      />
    </SettingsGroup>

    <SettingsGroup title="前端版本">
      <SettingsRow
        label="返回旧版集市"
        hint="切换到旧版前端；之后可在旧版设置里重新进入 Nova"
        clickable
        @click="switchFrontendPackage('master')"
      />
    </SettingsGroup>

    <FrontendStylePicker />

    <!-- 分组 1: 账号资料 -->
    <SettingsGroup title="账号资料">
      <div ref="accountGroup" class="options-anchor" />
      <SettingsExpander
        v-if="canCustomizeTitle"
        v-model:open="titleOpen"
        label="称号"
        :value="allInfo.customTitle"
        @update:open="onTitleOpenChange"
      >
        <SettingsInput
          v-model="titleDraft"
          label="称号"
          placeholder="1~12 个字符"
          autocomplete="off"
        />
        <button type="button" class="options-form-btn options-form-btn--primary" @click="saveTitle">
          保存
        </button>
      </SettingsExpander>
      <SettingsExpander
        v-model:open="userNameOpen"
        label="用户名"
        :value="allInfo.name"
        @update:open="onUserNameOpenChange"
      >
        <SettingsInput
          v-model="userNameDraft"
          label="用户名"
          placeholder="展示名称"
          autocomplete="nickname"
        />
        <button type="button" class="options-form-btn options-form-btn--primary" @click="saveUserName">
          保存
        </button>
      </SettingsExpander>

      <SettingsExpander
        v-model:open="userIntroOpen"
        label="个人简介"
        :value="allInfo.intro"
        @update:open="onUserIntroOpenChange"
      >
        <SettingsInput
          v-model="userIntroDraft"
          label="个人简介"
          placeholder="一句话介绍自己"
          autocomplete="off"
        />
        <button type="button" class="options-form-btn options-form-btn--primary" @click="saveUserIntro">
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

    <!-- 分组 2: 安全 -->
    <SettingsGroup title="安全">
      <SettingsExpander v-model:open="passwordOpen" label="修改密码">
        <SettingsInput
          v-model="passwordForm.vcode"
          label="邮箱验证码"
          placeholder="发送到绑定邮箱"
          inputmode="numeric"
          autocomplete="one-time-code"
        />
        <button type="button" class="options-form-btn options-form-btn--secondary" @click="sendPasswordCode">
          发送验证码
        </button>
        <SettingsInput
          v-model="passwordForm.password1"
          label="新密码"
          type="password"
          placeholder="至少 6 位"
          autocomplete="new-password"
        />
        <SettingsInput
          v-model="passwordForm.password2"
          label="确认新密码"
          type="password"
          placeholder="再次输入"
          autocomplete="new-password"
        />
        <button type="button" class="options-form-btn options-form-btn--primary" @click="resetPassword">
          重置密码
        </button>
      </SettingsExpander>

      <SettingsExpander v-model:open="emailOpen" label="修改邮箱">
        <SettingsInput
          v-model="emailForm.newEmail"
          label="新邮箱"
          type="email"
          placeholder="新邮箱地址"
          autocomplete="email"
        />
        <button type="button" class="options-form-btn options-form-btn--secondary" @click="sendEmailCode">
          发送验证码
        </button>
        <SettingsInput
          v-model="emailForm.vcode"
          label="邮箱验证码"
          placeholder="发送到新邮箱"
          inputmode="numeric"
          autocomplete="one-time-code"
        />
        <button type="button" class="options-form-btn options-form-btn--primary" @click="resetEmail">
          修改邮箱
        </button>
      </SettingsExpander>
    </SettingsGroup>

    <!-- 分组 3: SSO 账号绑定 -->
    <SettingsGroup title="SSO 账号绑定">
      <SettingsExpander v-model:open="ssoOpen" label="UniSSO 绑定" :hint="ssoBound ? '已绑定' : '未绑定'">
        <template v-if="ssoBound">
          <p class="options-hint">
            当前绑定 SSO：{{ ssoBoundUsername || '未知' }}
            <span v-if="ssoBoundAt" class="options-hint__meta">
              绑定于 {{ ssoBoundAt }}
            </span>
          </p>
          <SettingsInput
            v-model="ssoUnbindPassword"
            label="登录密码"
            type="password"
            placeholder="输入登录密码以确认解绑"
            autocomplete="current-password"
          />
          <button
            type="button"
            class="options-form-btn options-form-btn--primary"
            :disabled="ssoBusy"
            @click="confirmUnbindSso"
          >
            解绑 SSO
          </button>
        </template>
        <template v-else>
          <p class="options-hint">
            绑定后可使用 UniSSO 账号直接登录集市。点击下方按钮将跳转至 UniSSO 完成授权。
          </p>
          <button
            type="button"
            class="options-form-btn options-form-btn--primary"
            :disabled="ssoBusy"
            @click="startSsoBind"
          >
            绑定 UniSSO
          </button>
        </template>
      </SettingsExpander>
    </SettingsGroup>

    <SettingsGroup title="外观">
      <div class="options-color-mode">
        <span>显示模式</span>
        <div class="options-color-mode__options" role="group" aria-label="显示模式">
          <button
            v-for="option in colorModeOptions"
            :key="option.value"
            type="button"
            :class="{ 'is-active': colorMode === option.value }"
            :aria-pressed="colorMode === option.value"
            @click="setColorMode(option.value)"
          >
            {{ option.label }}
          </button>
        </div>
      </div>
      <SkinSettings />
    </SettingsGroup>

    <!-- 分组 4: 通用 -->
    <SettingsGroup title="通用">
      <SettingsToggle
        :model-value="isPushDisabled"
        title="禁用邮箱推送"
        hint="开启后将不再接收系统邮件"
        @update:model-value="togglePush"
      />
    </SettingsGroup>

    <SettingsGroup title="屏蔽列表">
      <p class="options-hint">
        被屏蔽的用户不会出现在你的信息流里。名单只保存在当前浏览器，换设备或清除站点数据后会丢失，对方也不会收到通知。
      </p>
      <SettingsRow
        v-for="item in blocked"
        :key="item.id"
        :label="item.name || `UID ${item.id}`"
        :hint="`UID ${item.id}`"
      >
        <button type="button" class="options-form-btn options-form-btn--secondary" @click="unblockUser(item.id)">
          取消屏蔽
        </button>
      </SettingsRow>
      <p v-if="!blocked.length" class="options-hint">
        还没有屏蔽任何人。
      </p>
    </SettingsGroup>

    <SettingsGroup title="悬浮助手">
      <SettingsToggle
        :model-value="desktopLauncherEnabled"
        title="电脑端悬浮小秋"
        hint="开启后电脑端右下角显示悬浮球，点击打开可拖拽、可缩放的小窗"
        @update:model-value="setDesktopLauncherEnabled"
      />
      <SettingsToggle
        :model-value="mobileLauncherEnabled"
        title="手机端悬浮小秋"
        hint="开启后手机端显示悬浮球，点击进入完整小秋页面"
        @update:model-value="setMobileLauncherEnabled"
      />
    </SettingsGroup>

    <SettingsGroup title="推荐流">
      <div class="options-rec">
        <p class="options-hint">
          {{ recHint }}
        </p>
        <div class="options-rec__modes" role="group" aria-label="推荐模式">
          <button
            type="button"
            class="options-rec__mode"
            :class="{ 'options-rec__mode--active': recSettings?.mode === 'auto' }"
            :aria-pressed="recSettings?.mode === 'auto'"
            :disabled="recSaving"
            @click="chooseRecMode('auto')"
          >
            默认
          </button>
          <button
            type="button"
            class="options-rec__mode"
            :class="{ 'options-rec__mode--active': recSettings?.mode === 'on' }"
            :aria-pressed="recSettings?.mode === 'on'"
            :disabled="recSaving"
            @click="chooseRecMode('on')"
          >
            为你推荐
          </button>
          <button
            type="button"
            class="options-rec__mode"
            :class="{ 'options-rec__mode--active': recSettings?.mode === 'off' }"
            :aria-pressed="recSettings?.mode === 'off'"
            :disabled="recSaving"
            @click="chooseRecMode('off')"
          >
            按时间
          </button>
        </div>
      </div>
    </SettingsGroup>

    <!-- 分组 5: 开发者(默认折叠) -->
    <SettingsGroup title="开发者">
      <SettingsExpander v-model:open="patOpen" label="个人访问令牌(PAT)" hint="用于 MCP 等对外调用">
        <ApiTokenPanel v-if="patOpen" />
      </SettingsExpander>
    </SettingsGroup>

    <button type="button" class="options-logout" :disabled="loggingOut" @click="logout">
      {{ loggingOut ? '正在退出…' : '退出登录' }}
    </button>
  </div>
</template>

<style scoped lang="scss">
/* 双写类名提高特异性：布局层 .content > * 会给子页 max-width:100%，
   同特异性时按注入顺序可能反超，这里确保表单类容器按规范收窄到 840px 居中 */
.options-page.options-page {
  width: 100%;
  max-width: 840px;
  margin: 0 auto;
  padding: 0 14px 2rem;
  box-sizing: border-box;
  min-height: 100%;
  color: var(--color-text);
  background: var(--color-bg);
}

/* 资料卡内部件做纯几何覆盖（不动取色与事件语义）：
   借 .settings-hero 祖先抬高一层特异性，保证压过组件自身样式 */
.options-page :deep(.settings-hero .settings-hero__progress) {
  max-width: 300px; /* 经验条限定在信息块内，不通栏拉满 */
}

.options-page :deep(.settings-hero .settings-hero__card) {
  display: flex;
  flex-direction: column;
}

/* 「编辑资料」由通栏大按钮收为正常尺寸胶囊，底部右对齐 */
.options-page :deep(.settings-hero .settings-hero__edit-btn) {
  align-self: flex-end;
  width: auto;
  min-width: 96px;
  min-height: 40px;
  box-sizing: border-box;
  padding: 0 20px;
  margin-top: 12px;
}

/* 锚点：点「编辑资料」后滚动定位用（不可见） */
.options-anchor {
  position: relative;
  top: -100px;
  visibility: hidden;
}

/* 表单内按钮：跟随全局胶囊风格 */
.options-form-btn {
  width: 100%;
  padding: 9px 16px;
  border: 1px solid transparent;
  border-radius: var(--radius-full);
  font-size: 13px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &--primary {
    background: var(--color-primary);
    color: var(--color-unread-text);

    &:hover {
      background: var(--accent-hover);
    }
  }

  &--secondary {
    background: var(--color-tag-bg);
    color: var(--accent);

    &:hover {
      background: var(--accent-soft);
    }
  }
}

/* 退出登录：语义红仅用于危险操作的弱提醒 */
.options-logout {
  margin-top: 24px;
  width: 100%;
  padding: 12px;
  background: var(--color-card);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-full);
  color: var(--color-error);
  font-size: 14px;
  font-weight: 500;
  font-family: inherit;
  cursor: pointer;
  transition:
    background 0.15s ease,
    border-color 0.15s ease;
  -webkit-tap-highlight-color: transparent;

  &:hover:not(:disabled) {
    background: var(--color-error-soft);
    border-color: var(--color-error);
  }

  &:disabled {
    cursor: wait;
    opacity: 0.6;
  }
}

.options-color-mode {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 16px;
  border-bottom: 1px solid var(--color-hr);
  color: var(--color-text);
  font-size: 14px;
}

.options-color-mode__options {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
}

.options-color-mode__options button {
  min-height: 32px;
  padding: 4px 0;
  border: 0;
  border-bottom: 2px solid transparent;
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  font-size: 13px;
  cursor: pointer;
}

.options-color-mode__options button.is-active {
  border-bottom-color: var(--accent);
  color: var(--color-text);
  font-weight: 650;
}

.options-rec {
  padding: 14px 16px;
}

.options-rec__modes {
  display: flex;
  flex-wrap: wrap;
  gap: 22px;
  border-bottom: 1px solid var(--color-border);
}

.options-rec__mode {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  width: auto;
  height: auto;
  min-height: 40px;
  padding: 8px 0;
  border: 0;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  background: transparent;
  color: var(--color-text-secondary);
  font: inherit;
  font-size: 13px;
  line-height: 1.4;
  white-space: normal;
  cursor: pointer;
}

.options-rec__mode--active {
  border-bottom-color: var(--accent);
  background: transparent;
  color: var(--color-text);
  font-weight: 650;
}

.options-hint {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--color-text-secondary);
}

.options-hint__meta {
  display: inline-block;
  margin-left: 8px;
  font-size: 12px;
  color: var(--color-text-muted);
}
</style>
