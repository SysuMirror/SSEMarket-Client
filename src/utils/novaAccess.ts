import { computed } from 'vue'
import { useExperienceStore } from '@/store/experienceStore'
import { useFeatureFlagStore } from '@/store/featureFlagStore'
import { useUserStore } from '@/store/userStore'

/** Nova 及其内置新版小秋的统一准入：全量发版 > 逐用户授权 > 固定管理员预览。 */
export function useNovaAccess() {
  const experiences = useExperienceStore()
  const features = useFeatureFlagStore()
  const { userInfo } = useUserStore()

  const allowed = computed(() => {
    if (!features.isEnabled('nova.enabled'))
      return false
    if (features.isEnabled('nova.full_rollout'))
      return true
    if (experiences.hasExperience('nova'))
      return true
    return userInfo.email.trim().toLowerCase() === 'ssemarket@163.com'
  })

  return { allowed, experiences, features }
}
