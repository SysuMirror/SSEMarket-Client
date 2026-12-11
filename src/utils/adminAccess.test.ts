import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test
import test from 'node:test'
import { isAdminPath, isBootstrapAdminEmail, safeAdminRedirect } from './adminAccess'

test('bootstrap admin email comparison is case-insensitive and trimmed', () => {
  assert.equal(isBootstrapAdminEmail('ssemarket@163.com'), true)
  assert.equal(isBootstrapAdminEmail(' SSEMarket@163.COM '), true)
  assert.equal(isBootstrapAdminEmail('other@163.com'), false)
  assert.equal(isBootstrapAdminEmail(null), false)
})

test('admin path matching does not capture similarly named routes', () => {
  assert.equal(isAdminPath('/admin'), true)
  assert.equal(isAdminPath('/admin/login'), true)
  assert.equal(isAdminPath('/admin/features'), true)
  assert.equal(isAdminPath('/administrator'), false)
  assert.equal(isAdminPath('/post'), false)
})

test('admin redirects cannot leave the console', () => {
  assert.equal(safeAdminRedirect('/admin/posts?page=2'), '/admin/posts?page=2')
  assert.equal(safeAdminRedirect('https://example.com'), '/admin')
  assert.equal(safeAdminRedirect('/auth/login'), '/admin')
  assert.equal(safeAdminRedirect('/administrator'), '/admin')
})
