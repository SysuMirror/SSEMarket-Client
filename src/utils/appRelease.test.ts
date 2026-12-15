import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { formatBytes, normalizeAppRelease } from './appRelease'

describe('App 发布信息清洗', () => {
  it('保留地址合法的平台，丢掉未知平台和空地址', () => {
    const release = normalizeAppRelease({
      version: '0.6.7',
      publishedAt: '2026-11-16',
      notes: ['第一条', '', 42],
      mandatory: false,
      platforms: {
        android: { version: '0.6.7', build: 18, url: 'https://x/a.apk', size: 26970139 },
        windows: { version: '0.6.7', url: '/relative/w.exe' },
        tv: { version: '0.6.7', url: 'https://x/tv' },
      },
    })
    assert.ok(release)
    assert.deepEqual(Object.keys(release!.platforms), ['android'])
    assert.equal(release!.platforms.android!.build, 18)
    assert.deepEqual(release!.notes, ['第一条'])
  })

  it('一个平台都不剩时视为未发布', () => {
    assert.equal(normalizeAppRelease({ version: '0.6.7', platforms: {} }), null)
    assert.equal(normalizeAppRelease(null), null)
  })

  it('大小展示', () => {
    assert.equal(formatBytes(512 * 1024), '512 KB')
    assert.equal(formatBytes(26970139), '25.7 MB')
    assert.equal(formatBytes(0), '')
  })
})
