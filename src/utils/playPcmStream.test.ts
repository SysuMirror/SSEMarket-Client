/* eslint-disable test/no-import-node-test */
import assert from 'node:assert/strict'
import test from 'node:test'
import { playPcmStream } from './playPcmStream.ts'

function audioContext(endAutomatically = true) {
  const starts: number[] = []
  const stops: number[] = []
  const buffers: Float32Array[] = []
  const ctx = {
    currentTime: 0,
    destination: {},
    createBuffer(_: number, length: number, rate: number) {
      const samples = new Float32Array(length)
      buffers.push(samples)
      return { duration: length / rate, getChannelData: () => samples }
    },
    createBufferSource() {
      return {
        onended: null as (() => void) | null,
        connect() {},
        disconnect() {},
        start(time: number) {
          starts.push(time)
          if (endAutomatically)
            setTimeout(() => this.onended?.(), 0)
        },
        stop() { stops.push(1) },
      }
    },
  }
  return { ctx: ctx as unknown as AudioContext, starts, stops, buffers }
}

function audioResponse(...parts: Uint8Array[]) {
  return new Response(new ReadableStream({
    start(controller) {
      for (const part of parts) controller.enqueue(part)
      controller.close()
    },
  }), { headers: { 'X-Sample-Format': 's16le', 'X-Sample-Rate': '8000', 'X-Channels': '1' } })
}

test('plays samples spanning packet boundaries in order at the announced rate', async () => {
  const bytes = new Uint8Array((640 + 1) * 2)
  const view = new DataView(bytes.buffer)
  view.setInt16(0, -32768, true)
  view.setInt16(1280, 16384, true)
  const { ctx, starts, buffers } = audioContext()
  await playPcmStream(audioResponse(bytes.subarray(0, 1), bytes.subarray(1, 1281), bytes.subarray(1281)), ctx, new AbortController().signal)
  assert.deepEqual(buffers.map(b => b.length), [640, 1])
  assert.equal(buffers[0][0], -1)
  assert.equal(buffers[1][0], 0.5)
  assert.equal(starts[1], starts[0] + 640 / 8000)
})

test('abort releases queued audio and a producer waiting for playback capacity', async () => {
  const controller = new AbortController()
  const { ctx, starts, stops } = audioContext(false)
  const playback = playPcmStream(audioResponse(new Uint8Array(8000 * 2 * 5)), ctx, controller.signal)
  await new Promise(resolve => setTimeout(resolve, 0))
  const scheduled = starts.length
  assert.ok(scheduled > 0 && scheduled < 20)
  controller.abort()
  await assert.rejects(playback, { name: 'AbortError' })
  assert.equal(stops.length, scheduled)
  assert.equal(starts.length, scheduled)
})

test('truncated PCM is rejected without playing half a sample', async () => {
  const { ctx, starts } = audioContext()
  await assert.rejects(playPcmStream(audioResponse(Uint8Array.of(1)), ctx, new AbortController().signal))
  assert.equal(starts.length, 0)
})
