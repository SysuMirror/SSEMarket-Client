import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inferMsgType } from './toastType.js'

test('错误类关键词命中判 error', () => {
  const samples = [
    '登录失败',
    '失败了:-(',
    '密码错误',
    '无法连接服务器',
    '该格式不支持，请更换文件',
    '请求超时，请稍后再试',
    '链接已无效',
    '分区不存在',
    '请先登录后再操作',
    '禁止访问该页面',
  ]
  for (const msg of samples)
    assert.equal(inferMsgType(msg), 'error', msg)
})

test('警示类关键词命中判 warning', () => {
  const samples = [
    '请输入评论内容',
    '请填写商品名称',
    '请选择一个权限范围',
    '请上传头像图片',
    '用户名不能为空',
    '文件太大，不能超过60MB',
    '至少选择一个权限范围',
    '最多 5 张图片',
  ]
  for (const msg of samples)
    assert.equal(inferMsgType(msg), 'warning', msg)
})

test('成功类关键词命中判 success', () => {
  const samples = [
    '已置顶 1 小时',
    '已取消置顶',
    '草稿已保存',
    '已收藏',
    '已删除',
    '已公开',
    '已设为仅自己可见',
    '已退出登录',
    '代码已复制',
    '商品发布成功',
    '已切换主题',
    '已禁用该插件',
    '已启用深色模式',
    '欢迎回来',
  ]
  for (const msg of samples)
    assert.equal(inferMsgType(msg), 'success', msg)
})

test('规则按 error > warning > success 顺序匹配', () => {
  // 同时含 error 与 warning 关键词：error 优先
  assert.equal(inferMsgType('上传失败：请选择文件'), 'error')
  // 同时含 warning 与 success 关键词：warning 优先
  assert.equal(inferMsgType('请选择头像，草稿已保存'), 'warning')
  // “请先登录”优先归 error，即使文案同时带成功措辞
  assert.equal(inferMsgType('已保存，但请先登录'), 'error')
})

test('未命中任何规则时保守返回 info', () => {
  const neutral = [
    '',
    '验证码已发送',
    '提交中，请稍候…',
    '操作太频繁，请稍后再试',
    '验证码发过去啦',
    '登录过期，请重新登录',
    'network error', // 纯英文不做匹配，避免误判
  ]
  for (const msg of neutral)
    assert.equal(inferMsgType(msg), 'info', msg)
})
