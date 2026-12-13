import { opsagentBaseURL } from '@/api/opsagent/baseUrl'
import { opsagentAuthHeaders } from '@/api/opsagent/headers'
import { ensureAccessToken } from '@/api/req'
import { WAV_BATCH_TYPE } from '@/utils/playWavBatches'

export interface SpeechOptions {
  enabled: boolean
  voices: { voice_id: number, name: string }[]
  languages: string[]
}

export interface SpeechPreference {
  voice_id: number
  text_lang: string
  direct_reply: true
}

export async function fetchSpeechOptions(signal: AbortSignal): Promise<SpeechOptions | undefined> {
  if (!(await ensureAccessToken()))
    return
  const res = await fetch(`${opsagentBaseURL()}/api/v1/agent/speech/options`, {
    headers: opsagentAuthHeaders(),
    signal,
    redirect: 'error',
    cache: 'no-store',
  })
  if (!res.ok)
    return
  const { data } = await res.json() as { data?: SpeechOptions }
  if (data?.enabled && data.voices?.length && data.languages?.length)
    return data
}

export async function fetchSpeech(runId: string, url: string, signal: AbortSignal) {
  const path = `/api/v1/agent/speech/${runId}`
  if (!/^[\w-]+$/.test(runId) || url !== path)
    throw new Error('语音地址无效')
  if (!(await ensureAccessToken()))
    throw new Error('请重新登录后使用语音')
  const res = await fetch(opsagentBaseURL() + path, {
    headers: { ...opsagentAuthHeaders(), Accept: WAV_BATCH_TYPE },
    signal,
    redirect: 'error',
    cache: 'no-store',
  })
  if (!res.ok)
    throw new Error('本次语音暂不可用')
  return res
}

export async function synthesizeReply(sessionId: string, text: string, voiceId: number, language: string, signal: AbortSignal) {
  if (!(await ensureAccessToken()))
    throw new Error('请重新登录后使用语音')
  const res = await fetch(`${opsagentBaseURL()}/api/v1/agent/speech/replay`, {
    method: 'POST',
    headers: { ...opsagentAuthHeaders(), 'Content-Type': 'application/json', 'Accept': WAV_BATCH_TYPE },
    body: JSON.stringify({ session_id: sessionId, text, voice_id: voiceId, text_lang: language }),
    signal,
    redirect: 'error',
    cache: 'no-store',
  })
  if (!res.ok)
    throw new Error(res.status === 429 ? '语音正忙，请稍后再点一次' : '这条回复暂时无法朗读')
  return res
}
