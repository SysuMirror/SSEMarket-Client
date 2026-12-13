import assert from 'node:assert/strict'
// eslint-disable-next-line test/no-import-node-test
import test from 'node:test'
import { extractPostImages, stripPostImageMarkup } from './postImages'

test('extracts pipe-separated Photos like the legacy feed', () => {
  assert.deepEqual(
    extractPostImages('', 'https://image.ssemarket.cn/a.jpg|https://image.ssemarket.cn/b.jpg'),
    ['https://image.ssemarket.cn/a.jpg', 'https://image.ssemarket.cn/b.jpg'],
  )
})

test('extracts JSON array Photos', () => {
  assert.deepEqual(
    extractPostImages('', '["https://image.ssemarket.cn/a.jpg","https://image.ssemarket.cn/b.jpg"]'),
    ['https://image.ssemarket.cn/a.jpg', 'https://image.ssemarket.cn/b.jpg'],
  )
})

test('extracts multiple Markdown images and removes their markup', () => {
  const content = '前文![a](https://image.ssemarket.cn/a.jpg)中间![b](https://image.ssemarket.cn/b.jpg)后文'
  assert.deepEqual(extractPostImages(content), [
    'https://image.ssemarket.cn/a.jpg',
    'https://image.ssemarket.cn/b.jpg',
  ])
  assert.equal(stripPostImageMarkup(content), '前文中间后文')
})
