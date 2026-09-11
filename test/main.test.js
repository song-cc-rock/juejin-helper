const assert = require('node:assert/strict')
const test = require('node:test')
const { parseCookies } = require('../src/main.js')

test('解析 Cookie 请求头', () => {
  assert.deepEqual(parseCookies('session=abc; token=a=b'), [
    { name: 'session', value: 'abc', domain: '.juejin.cn', path: '/', secure: true, sameSite: 'Lax' },
    { name: 'token', value: 'a=b', domain: '.juejin.cn', path: '/', secure: true, sameSite: 'Lax' },
  ])
})

test('拒绝空 Cookie', () => {
  assert.throws(() => parseCookies(''), /缺少 COOKIE/)
})
