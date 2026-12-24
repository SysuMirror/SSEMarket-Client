import { onUnmounted, ref } from 'vue'

// The MP3 contains a full 32-second cycle and 240 ms of matching audio
// on either side. Keep encoder delay and end padding outside the loop.
const loopSeconds = 32
const leadIn = 0.24

export function useAnnualMusic(onError: () => void) {
  const playing = ref(false)
  const controller = new AbortController()
  let context: AudioContext | undefined
  let source: AudioBufferSourceNode | undefined
  let enabled = true
  let loading = false

  async function startMusic() {
    if (!enabled || controller.signal.aborted || playing.value) return
    try {
      const ctx = context ??= new AudioContext()
      // Request resume inside the user gesture. Autoplay can leave the
      // initial resume pending until the user opens the first page.
      if (ctx.state !== 'running')
        void ctx.resume().catch(() => {})
      if (source || loading) return
      loading = true
      ctx.onstatechange = () => {
        playing.value = !!source && ctx.state === 'running'
      }
      const res = await fetch(import.meta.env.BASE_URL + 'night-market.mp3', { signal: controller.signal })
      if (!res.ok) throw new Error('Soundtrack unavailable')
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer())
      if (controller.signal.aborted) return
      if (buffer.duration < leadIn + loopSeconds) throw new Error('Incomplete soundtrack')
      const node = ctx.createBufferSource()
      node.buffer = buffer
      node.loop = true
      node.loopStart = leadIn
      node.loopEnd = leadIn + loopSeconds
      const fade = ctx.createGain()
      fade.gain.setValueAtTime(0, ctx.currentTime)
      fade.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.05)
      node.connect(fade).connect(ctx.destination)
      node.start(0, leadIn)
      source = node
      playing.value = ctx.state === 'running'
    } catch {
      if (!controller.signal.aborted) onError()
      loading = false
    }
  }

  function toggleMusic() {
    enabled = !playing.value
    if (enabled) void startMusic()
    else void context?.suspend().catch(onError)
  }

  onUnmounted(() => {
    controller.abort()
    source?.stop()
    if (context) {
      context.onstatechange = null
      void context.close()
    }
  })
  return { playing, toggleMusic, startMusic }
}
