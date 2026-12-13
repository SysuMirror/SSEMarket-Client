/** Each length-prefixed frame contains one complete Voice Studio WAV file. */
export const WAV_BATCH_TYPE = 'application/vnd.voice-studio.wav-batches'
const MAX_WAV_BYTES = 64 * 1024 * 1024

async function* wavFiles(reader: ReadableStreamDefaultReader<Uint8Array>, signal: AbortSignal) {
  const header = new Uint8Array(4)
  let file: Uint8Array<ArrayBuffer> | undefined
  let used = 0
  while (true) {
    const { done, value } = await reader.read()
    signal.throwIfAborted()
    if (done)
      break
    let offset = 0
    while (offset < value.length) {
      const target = file ?? header
      const size = Math.min(target.length - used, value.length - offset)
      target.set(value.subarray(offset, offset + size), used)
      offset += size
      used += size
      if (used < target.length)
        continue
      used = 0
      if (!file) {
        const length = new DataView(header.buffer).getUint32(0, false)
        if (length < 44 || length > MAX_WAV_BYTES)
          throw new Error('语音文件长度无效')
        file = new Uint8Array(length)
      }
      else {
        const wav = new DataView(file.buffer)
        if (wav.getUint32(0) !== 0x52494646 || wav.getUint32(8) !== 0x57415645) // RIFF / WAVE
          throw new Error('语音文件格式无效')
        yield file.buffer
        file = undefined
      }
    }
  }
  if (file || used)
    throw new Error('语音文件传输不完整')
}

export async function playWavBatches(response: Response, context: AudioContext, signal: AbortSignal) {
  signal.throwIfAborted()
  if (!response.body)
    throw new Error('语音文件为空')
  const reader = response.body.getReader()
  const playing = new Map<AudioBufferSourceNode, () => void>()
  let previous = Promise.resolve()
  let nextStart = 0

  function stop() {
    void reader.cancel().catch(() => {})
    for (const [node, release] of playing) {
      try {
        node.stop()
      }
      finally {
        release()
      }
    }
  }

  signal.addEventListener('abort', stop, { once: true })
  try {
    for await (const wav of wavFiles(reader, signal)) {
      // Decoding the original file preserves the browser resampler's state across
      // the whole batch. Tiny independent PCM sources create transients on some devices.
      const audio = await context.decodeAudioData(wav)
      signal.throwIfAborted()
      const node = context.createBufferSource()
      node.buffer = audio
      node.connect(context.destination)
      const start = Math.max(context.currentTime, nextStart)
      node.start(start)
      nextStart = start + audio.duration
      const ended = new Promise<void>((resolve) => {
        const release = () => {
          node.onended = null
          node.disconnect()
          playing.delete(node)
          resolve()
        }
        node.onended = release
        playing.set(node, release)
      })
      // Keep the following complete batch scheduled before the current one ends.
      await previous
      signal.throwIfAborted()
      previous = ended
    }
    await previous
  }
  finally {
    signal.removeEventListener('abort', stop)
    stop()
    reader.releaseLock()
  }
}
