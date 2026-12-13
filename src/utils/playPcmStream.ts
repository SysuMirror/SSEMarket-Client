/** Play signed, little-endian mono PCM with bounded Web Audio scheduling. */
export async function playPcmStream(response: Response, context: AudioContext, signal: AbortSignal) {
  signal.throwIfAborted()
  const rate = Number(response.headers.get('X-Sample-Rate'))
  if (!response.body || !Number.isInteger(rate) || rate < 8000 || rate > 192000
    || response.headers.get('X-Sample-Format') !== 's16le' || response.headers.get('X-Channels') !== '1') {
    throw new Error('不支持的音频格式')
  }
  const reader = response.body.getReader()
  const block = new Uint8Array(Math.ceil(rate * 0.08) * 2)
  const queue = new Map<AudioBufferSourceNode, { ended: Promise<void>, release: () => void }>()
  let pos = 0
  let nextStart = 0

  function stop() {
    void reader.cancel().catch(() => {})
    for (const [node, item] of queue) {
      try {
        node.stop()
      }
      finally {
        item.release()
      }
    }
  }

  async function schedule(size: number) {
    // Limit decoded audio ahead of the playback head. Slow devices apply backpressure
    // to the fetch stream instead of retaining the entire answer in AudioBuffers.
    if (nextStart - context.currentTime >= 1 && queue.size)
      await queue.values().next().value?.ended
    signal.throwIfAborted()
    const audio = context.createBuffer(1, size / 2, rate)
    const samples = audio.getChannelData(0)
    const data = new DataView(block.buffer)
    for (let i = 0; i < samples.length; i++)
      samples[i] = data.getInt16(i * 2, true) / 32768
    const node = context.createBufferSource()
    node.buffer = audio
    node.connect(context.destination)
    let done!: () => void
    const ended = new Promise<void>((resolve) => {
      done = resolve
    })
    const release = () => {
      node.onended = null
      node.disconnect()
      queue.delete(node)
      done()
    }
    node.onended = release
    const start = Math.max(context.currentTime + 0.015, nextStart)
    node.start(start)
    queue.set(node, { ended, release })
    nextStart = start + audio.duration
  }

  signal.addEventListener('abort', stop, { once: true })
  try {
    while (true) {
      const { value, done } = await reader.read()
      signal.throwIfAborted()
      if (done)
        break
      for (let offset = 0; offset < value.length;) {
        const count = Math.min(value.length - offset, block.length - pos)
        block.set(value.subarray(offset, offset + count), pos)
        pos += count
        offset += count
        if (pos === block.length) {
          await schedule(pos)
          pos = 0
        }
      }
    }
    if (pos % 2)
      throw new Error('音频数据不完整')
    if (pos)
      await schedule(pos)
    await Promise.all([...queue.values()].map(item => item.ended))
  }
  finally {
    signal.removeEventListener('abort', stop)
    stop()
    reader.releaseLock()
  }
}
