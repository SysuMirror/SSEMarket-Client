import type { AdminProfile } from '@/api/admin/types'
import { computed, ref } from 'vue'
import {
  ADMIN_UNAUTHORIZED_EVENT,
  clearPersistedAdminSession,
  persistAdminProfile,
  persistAdminSession,
  readAdminToken,
  readStoredAdmin,
} from '@/api/admin/session'

const token = ref(readAdminToken())
const admin = ref<AdminProfile | null>(readStoredAdmin())
const isAuthenticated = computed(() => Boolean(token.value))

function setSession(nextToken: string, nextAdmin: AdminProfile) {
  token.value = nextToken
  admin.value = nextAdmin
  persistAdminSession(nextToken, nextAdmin)
}

function setAdmin(nextAdmin: AdminProfile) {
  admin.value = nextAdmin
  persistAdminProfile(nextAdmin)
}

function clearSession() {
  token.value = ''
  admin.value = null
  clearPersistedAdminSession()
}

if (typeof window !== 'undefined') {
  window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, clearSession)
}

export function useAdminAuthStore() {
  return {
    token,
    admin,
    isAuthenticated,
    setSession,
    setAdmin,
    clearSession,
  }
}
