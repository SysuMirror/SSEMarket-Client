import type { VoiceOptions } from '@/api/xiaoqiu/voice'
import { computed, onBeforeUnmount, ref } from 'vue'
import { getVoiceOptions, synthesizeSpeech, transcribeAudio } from '@/api/xiaoqiu/voice'

let audioContext: AudioContext | null = null
const activeSources = new Set<AudioBufferSourceNode>()
let speechAbort: AbortController | null = null
let recorder: MediaRecorder | null = null
let recorderStream: MediaStream | null = null
let recordChunks: Blob[] = []
let recordTimer: ReturnType<typeof setTimeout> | null = null
let cancelRecording = false

function getAudioContext() {
  if (!audioContext)
    audioContext = new AudioContext()
  return audioContext
}

function stopScheduledSources() {
  for (const source of activeSources) {
    try {
      source.stop()
    }
    catch {
      // already stopped
    }
  }
  activeSources.clear()
}

function scheduleBuffer(context: AudioContext, buffer: AudioBuffer, startAt?: number) {
  const source = context.createBufferSource()
  source.buffer = buffer
  source.connect(context.destination)
  const start = Math.max(startAt ?? context.currentTime, context.currentTime)
  source.start(start)
  activeSources.add(source)
  source.onended = () => activeSources.delete(source)
  return start + buffer.duration
}

async function readAll(response: Response): Promise<Uint8Array> {
  const buffer = await response.arrayBuffer()
  return new Uint8Array(buffer)
}

async function playWavBatches(response: Response, signal: AbortSignal) {
  if (!response.body)
    throw new Error('语音响应为空')
  const context = getAudioContext()
  await context.resume()
  const reader = response.body.getReader()
  let pending = new Uint8Array(0)
  let nextStart = context.currentTime + 0.02

  const consume = async (bytes: Uint8Array) => {
    const merged = new Uint8Array(pending.length + bytes.length)
    merged.set(pending)
    merged.set(bytes, pending.length)
    pending = merged
    while (pending.length >= 4) {
      const length = new DataView(pending.buffer, pending.byteOffset, 4).getUint32(0, false)
      if (length < 44 || length > 64 * 1024 * 1024)
        throw new Error('语音文件格式无效')
      if (pending.length < 4 + length)
        return
      const wav = pending.slice(4, 4 + length)
      pending = pending.slice(4 + length)
      const decoded = await context.decodeAudioData(wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength))
      signal.throwIfAborted()
      nextStart = scheduleBuffer(context, decoded, nextStart)
    }
  }

  while (true) {
    const { done, value } = await reader.read()
    if (done)
      break
    await consume(value)
  }
  if (pending.length)
    throw new Error('语音文件传输不完整')
  if (activeSources.size) {
    await new Promise<void>((resolve) => {
      const check = () => {
        if (!activeSources.size || signal.aborted)
          resolve()
        else
          setTimeout(check, 80)
      }
      check()
    })
  }
}

async function playPcm(response: Response, signal: AbortSignal) {
  const sampleRate = Number(response.headers.get('X-Sample-Rate'))
  const channels = Number(response.headers.get('X-Channels') || '1')
  if (!Number.isInteger(sampleRate) || sampleRate < 8000 || sampleRate > 192000)
    throw new Error('不支持的音频采样率')
  const bytes = await readAll(response)
  signal.throwIfAborted()
  const bytesPerSample = 2
  const frameCount = Math.floor(bytes.byteLength / bytesPerSample / channels)
  if (!frameCount)
    throw new Error('语音内容为空')
  const context = getAudioContext()
  await context.resume()
  const buffer = context.createBuffer(channels, frameCount, sampleRate)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  for (let channel = 0; channel < channels; channel++) {
    const data = buffer.getChannelData(channel)
    for (let i = 0; i < frameCount; i++) {
      data[i] = Math.max(-1, Math.min(1, view.getInt16(offset, true) / 32768))
      offset += bytesPerSample
    }
  }
  scheduleBuffer(context, buffer)
  await new Promise<void>((resolve) => {
    const check = () => {
      if (!activeSources.size || signal.aborted)
        resolve()
      else
        setTimeout(check, 80)
    }
    check()
  })
}

async function playAudioResponse(response: Response, signal: AbortSignal) {
  if (response.status === 204)
    return
  const contentType = (response.headers.get('Content-Type') || '').split(';')[0].trim().toLowerCase()
  if (contentType === 'application/vnd.voice-studio.wav-batches') {
    await playWavBatches(response, signal)
    return
  }
  if (contentType === 'application/octet-stream' || contentType === 'audio/l16') {
    await playPcm(response, signal)
    return
  }
  const bytes = await readAll(response)
  const context = getAudioContext()
  await context.resume()
  const decoded = await context.decodeAudioData(new Uint8Array(bytes).buffer)
  scheduleBuffer(context, decoded)
  await new Promise<void>((resolve) => {
    const check = () => {
      if (!activeSources.size || signal.aborted)
        resolve()
      else
        setTimeout(check, 80)
    }
    check()
  })
}

export function useXiaoqiuVoice() {
  const options = ref<VoiceOptions | null>(null)
  const loading = ref(false)
  const speaking = ref(false)
  const recording = ref(false)
  const transcribing = ref(false)
  const error = ref('')
  const transcript = ref('')
  const autoSpeak = ref(false)
  const selectedVoiceId = ref(0)

  try {
    autoSpeak.value = localStorage.getItem('xq-auto-speak') === '1'
    selectedVoiceId.value = Number(localStorage.getItem('xq-voice-id') || '0')
  }
  catch {
    // ignore storage errors
  }

  const enabled = computed(() => options.value?.enabled === true && options.value.configured)
  const voiceId = computed(() => {
    const voices = options.value?.voices ?? []
    if (voices.some(voice => voice.id === selectedVoiceId.value))
      return selectedVoiceId.value
    return options.value?.default_voice_id || 0
  })
  const textLang = computed(() => options.value?.text_lang || 'all_zh')

  async function loadOptions() {
    loading.value = true
    try {
      options.value = await getVoiceOptions()
      const voices = options.value.voices ?? []
      if (!voices.some(voice => voice.id === selectedVoiceId.value))
        selectedVoiceId.value = options.value.default_voice_id || voices[0]?.id || 0
      error.value = ''
    }
    catch (cause) {
      options.value = null
      error.value = cause instanceof Error ? cause.message : '语音服务暂不可用'
    }
    finally {
      loading.value = false
    }
  }

  function setVoice(id: number) {
    if (!(options.value?.voices ?? []).some(voice => voice.id === id))
      return
    selectedVoiceId.value = id
    try {
      localStorage.setItem('xq-voice-id', String(id))
    }
    catch {
      // ignore storage errors
    }
  }

  function setAutoSpeak(value: boolean) {
    autoSpeak.value = value
    try {
      localStorage.setItem('xq-auto-speak', value ? '1' : '0')
    }
    catch {
      // ignore storage errors
    }
    if (!value)
      stop()
  }

  function stop() {
    speechAbort?.abort()
    speechAbort = null
    stopScheduledSources()
    speaking.value = false
  }

  async function speak(text: string) {
    const content = text.trim()
    if (!enabled.value || !content)
      return
    stop()
    const controller = new AbortController()
    speechAbort = controller
    speaking.value = true
    error.value = ''
    try {
      const response = await synthesizeSpeech({
        text: content,
        voice_id: voiceId.value || undefined,
        text_lang: textLang.value,
      }, controller.signal)
      await playAudioResponse(response, controller.signal)
    }
    catch (cause) {
      if (!controller.signal.aborted) {
        console.error('[xiaoqiu] tts failed', cause)
        error.value = cause instanceof Error ? cause.message : '语音播放失败'
      }
    }
    finally {
      if (speechAbort === controller) {
        speechAbort = null
        speaking.value = false
      }
    }
  }

  async function startRecording() {
    if (recording.value || transcribing.value || !enabled.value)
      return
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      error.value = '当前浏览器不支持录音，请换用 Chrome 或 Safari。'
      return
    }
    error.value = ''
    transcript.value = ''
    cancelRecording = false
    try {
      recorderStream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
        .find(type => MediaRecorder.isTypeSupported(type))
      recorder = new MediaRecorder(recorderStream, mimeType ? { mimeType } : undefined)
      recordChunks = []
      recorder.ondataavailable = (event) => {
        if (event.data.size)
          recordChunks.push(event.data)
      }
      recorder.onstop = async () => {
        const blob = new Blob(recordChunks, { type: recorder?.mimeType || 'audio/webm' })
        recorderStream?.getTracks().forEach(track => track.stop())
        recorderStream = null
        recorder = null
        recording.value = false
        if (cancelRecording || !blob.size)
          return
        transcribing.value = true
        try {
          transcript.value = await transcribeAudio(blob)
        }
        catch (cause) {
          error.value = cause instanceof Error ? cause.message : '语音识别失败'
        }
        finally {
          transcribing.value = false
        }
      }
      recorder.start()
      recording.value = true
      recordTimer = setTimeout(() => void stopRecording(), 60_000)
    }
    catch (cause) {
      recorderStream?.getTracks().forEach(track => track.stop())
      recorderStream = null
      recorder = null
      recording.value = false
      error.value = cause instanceof Error ? cause.message : '无法打开麦克风'
    }
  }

  function stopRecording() {
    if (recordTimer) {
      clearTimeout(recordTimer)
      recordTimer = null
    }
    if (recorder && recorder.state !== 'inactive')
      recorder.stop()
  }

  function cancel() {
    cancelRecording = true
    stopRecording()
    stop()
    transcribing.value = false
  }

  onBeforeUnmount(() => {
    cancelRecording = true
    stopRecording()
    stop()
  })

  return {
    options,
    enabled,
    loading,
    speaking,
    recording,
    transcribing,
    error,
    transcript,
    autoSpeak,
    voiceId,
    voices: computed(() => options.value?.voices ?? []),
    textLang,
    loadOptions,
    setVoice,
    setAutoSpeak,
    speak,
    stop,
    startRecording,
    stopRecording,
    cancel,
  }
}
