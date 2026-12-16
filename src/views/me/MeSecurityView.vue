<script setup lang="ts">
import type { AllInfo } from '@/api/info/getInfo'
import { onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getSelfAllInfo, normalizeAllInfo } from '@/api/info/getInfo'
import { changeEmail } from '@/api/LoginAndRegister/changeEmail'
import { updatePassword } from '@/api/LoginAndRegister/forgetPwd'
import { sendCode } from '@/api/LoginAndRegister/utils'
import { showMsg } from '@/components/MessageBox'
import { SettingsGroup, SettingsInput, SettingsSubpage } from '@/components/settings'
import { useUserStore } from '@/store/userStore'

const router = useRouter()
const { userInfo, setToken, setRefreshToken, setUserInfo } = useUserStore()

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

const passwordForm = ref({ vcode: '', password1: '', password2: '' })
const emailForm = ref({ newEmail: '', vcode: '' })
let changingEmail = false

async function loadSelfInfo() {
  if (userInfo.userID <= 0)
    return
  try {
    allInfo.value = normalizeAllInfo(await getSelfAllInfo(userInfo.userID))
  }
  catch (e) {
    console.error(e)
  }
}

async function sendPasswordCode() {
  try {
    if (!allInfo.value.email) {
      showMsg('正在读取账号信息，请稍后再试', 'warning')
      return
    }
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
    void router.push('/auth/login')
  }
  catch (e) {
    showMsg('更新邮箱失败')
    console.error(e)
  }
  finally {
    changingEmail = false
  }
}

onMounted(() => {
  void loadSelfInfo()
})
</script>

<template>
  <SettingsSubpage title="安全">
    <SettingsGroup title="修改密码">
      <div class="settings-panel">
        <p class="settings-hint">
          验证码将发送到当前绑定邮箱 {{ allInfo.email || '—' }}
        </p>
        <SettingsInput
          v-model="passwordForm.vcode"
          label="邮箱验证码"
          placeholder="发送到绑定邮箱"
          inputmode="numeric"
          autocomplete="one-time-code"
        />
        <button type="button" class="settings-form-btn settings-form-btn--secondary" @click="sendPasswordCode">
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
        <button type="button" class="settings-form-btn settings-form-btn--primary" @click="resetPassword">
          重置密码
        </button>
      </div>
    </SettingsGroup>

    <SettingsGroup title="修改邮箱">
      <div class="settings-panel">
        <p class="settings-hint">
          修改成功后需要使用新邮箱重新登录
        </p>
        <SettingsInput
          v-model="emailForm.newEmail"
          label="新邮箱"
          type="email"
          placeholder="新邮箱地址"
          autocomplete="email"
        />
        <button type="button" class="settings-form-btn settings-form-btn--secondary" @click="sendEmailCode">
          发送验证码
        </button>
        <SettingsInput
          v-model="emailForm.vcode"
          label="邮箱验证码"
          placeholder="发送到新邮箱"
          inputmode="numeric"
          autocomplete="one-time-code"
        />
        <button type="button" class="settings-form-btn settings-form-btn--primary" @click="resetEmail">
          修改邮箱
        </button>
      </div>
    </SettingsGroup>
  </SettingsSubpage>
</template>
