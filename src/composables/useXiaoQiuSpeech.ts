import type { SpeechOptions, SpeechPreference } from '@/api/opsagent/speech'
import { onBeforeUnmount, ref, watch } from 'vue'
import { fetchSpeech, fetchSpeechOptions, synthesizeReply } from '@/api/opsagent/speech'
import { useUserStore } from '@/store/userStore'
import { playPcmStream } from '@/utils/playPcmStream'
import { playWavBatches, WAV_BATCH_TYPE } from '@/utils/playWavBatches'

export function useXiaoQiuSpeech() {
  const { userInfo } = useUserStore()
  const options = ref<SpeechOptions>()
  const enabled = ref(false)
  const voiceId = ref<number>()
  const language = ref('')
  const status = ref('')
  const replayId = ref('')
  let context: AudioContext | undefined
  let turn: AbortController | undefined

  function stop() {
    turn?.abort()
    turn = undefined
    replayId.value = ''
    status.value = ''
  }

  function disable() {
    stop()
    enabled.value = false
    if (context)
      void context.close().catch(() => {})
    context = undefined
  }

  const storageKey = (id: number) => `xiaoqiu:speech-prefs:${id}`
  watch(() => userInfo.userID, async (id, _, onCleanup) => {
    disable()
    options.value = undefined
    if (!id)
      return
    const controller = new AbortController()
    onCleanup(() => controller.abort())
    const catalog = await fetchSpeechOptions(controller.signal).catch(() => undefined)
    if (controller.signal.aborted || !catalog)
      return
    let preferred: Partial<SpeechPreference> = {}
    try {
      preferred = JSON.parse(localStorage.getItem(storageKey(id)) || '{}') || {}
    }
    catch { /* Browser storage is optional. */ }
    voiceId.value = catalog.voices.find(v => v.voice_id === preferred.voice_id)?.voice_id ?? catalog.voices[0].voice_id
    language.value = catalog.languages.find(l => l === preferred.text_lang) ?? catalog.languages[0]
    options.value = catalog
  }, { immediate: true })

  watch([voiceId, language], () => {
    if (!userInfo.userID || !options.value)
      return
    try {
      localStorage.setItem(storageKey(userInfo.userID), JSON.stringify({ voice_id: voiceId.value, text_lang: language.value }))
    }
    catch { /* Private browsing can disable storage. */ }
  })

  async function toggle() {
    if (enabled.value) {
      disable()
      return
    }
    if (!options.value)
      return
    let output: AudioContext | undefined
    try {
      // iOS/Chromium require creation and resume directly from the speaker gesture.
      output = context ?? new AudioContext()
      context = output
      enabled.value = true
      status.value = ''
      await output.resume()
    }
    catch {
      if (output !== context)
        return
      disable()
      status.value = '浏览器无法开启音频播放'
    }
  }

  async function replay(sessionId: string, id: string, text: string) {
    const alreadyPlaying = replayId.value === id
    stop()
    if (alreadyPlaying || !options.value || !voiceId.value || !language.value)
      return
    const controller = new AbortController()
    turn = controller
    replayId.value = id
    status.value = '正在重新合成这条回复…'
    try {
      const output = context ??= new AudioContext()
      await output.resume()
      controller.signal.throwIfAborted()
      const res = await synthesizeReply(sessionId, text, voiceId.value, language.value, controller.signal)
      controller.signal.throwIfAborted()
      status.value = '正在朗读'
      await playWavBatches(res, output, controller.signal)
      if (!controller.signal.aborted)
        status.value = ''
    }
    catch (err) {
      if (!controller.signal.aborted)
        status.value = err instanceof Error ? err.message : '本次朗读中断，请再次点击喇叭'
    }
    finally {
      if (turn === controller) {
        replayId.value = ''
        turn = undefined
      }
    }
  }

  function prepare() {
    stop()
    const output = context
    if (!enabled.value || !output || !voiceId.value || !language.value)
      return
    const controller = new AbortController()
    turn = controller
    const { signal } = controller
    let offered = false
    const speech: SpeechPreference = { voice_id: voiceId.value, text_lang: language.value, direct_reply: true }
    const onSpeech = (runId: string, url: string) => {
      if (offered || signal.aborted)
        return
      offered = true
      status.value = '正在合成…'
      void (async () => {
        const res = await fetchSpeech(runId, url, signal)
        if (signal.aborted)
          return
        if (res.status !== 204) {
          status.value = '正在朗读'
          const type = res.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase()
          if (type === WAV_BATCH_TYPE)
            await playWavBatches(res, output, signal)
          else if (type === 'application/octet-stream' || type === 'audio/l16')
            await playPcmStream(res, output, signal)
          else
            throw new Error('不支持的语音响应格式')
        }
        if (!signal.aborted)
          status.value = ''
      })().catch(() => {
        if (!signal.aborted)
          status.value = '本次语音暂不可用，可继续阅读回复'
      })
    }
    const finish = () => {
      if (!offered && !signal.aborted)
        status.value = '本次回复没有可用语音'
    }
    return { speech, onSpeech, finish }
  }

  onBeforeUnmount(disable)
  return { options, enabled, voiceId, language, status, toggle, stop, disable, prepare, replay, replayId }
}
