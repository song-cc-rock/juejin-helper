const assert = require('node:assert/strict')
const test = require('node:test')
const { parseCookies, parseLuckyValue } = require('../src/main.js')

test('解析 Cookie 请求头', () => {
  assert.deepEqual(parseCookies('session=abc; token=a=b'), [
    { name: 'session', value: 'abc', domain: '.juejin.cn', path: '/', secure: true, sameSite: 'Lax' },
    { name: 'token', value: 'a=b', domain: '.juejin.cn', path: '/', secure: true, sameSite: 'Lax' },
  ])
})

test('拒绝空 Cookie', () => {
  assert.throws(() => parseCookies(''), /缺少 COOKIE/)
})

test('解析页面幸运值', () => {
  assert.equal(parseLuckyValue('幸运值 266/6000'), 266)
  assert.throws(() => parseLuckyValue('幸运值加载中'), /未找到幸运值/)
})
