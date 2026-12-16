import assert from 'node:assert/strict'
import { createCipheriv, createHash } from 'node:crypto'
import { describe, it } from 'node:test'
import { encodePassword, PASSWORD_ENCODING_PREFIX } from './password'

describe('password transport encoding', () => {
  it('uses the v2 plaintext prefix expected by the server', () => {
    assert.equal(PASSWORD_ENCODING_PREFIX, 'v2:')
    assert.equal(encodePassword('secret123'), 'v2:secret123')
  })

  it('keeps passwords containing colons, spaces and unicode intact', () => {
    for (const password of ['p@ss:wörd', 'v2:nested', '  spaced  ', '中文密码']) {
      assert.equal(encodePassword(password), `v2:${password}`)
    }
  })

  it('no longer produces legacy AES-CBC ciphertext', () => {
    const key = 'test-only-key'
    const keyBuf = Buffer.alloc(16)
    Buffer.from(key, 'utf8').copy(keyBuf)
    const iv = Buffer.from(
      createHash('sha256').update(key, 'utf8').digest('hex').slice(0, 16),
      'ascii',
    )
    const cipher = createCipheriv('aes-128-cbc', keyBuf, iv)
    const legacy = Buffer.concat([cipher.update('secret123', 'utf8'), cipher.final()]).toString('base64')

    assert.notEqual(encodePassword('secret123'), legacy)
    assert.equal(encodePassword('secret123'), 'v2:secret123')
  })
})
