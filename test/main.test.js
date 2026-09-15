const assert = require('node:assert/strict')
const test = require('node:test')
const { findAction, getLuckyValue, parseCookies, parseLuckyValue, request } = require('../src/main.js')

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

test('通过浏览器上下文读取接口', async () => {
  let requestedUrl = ''
  const page = {
    context: () => ({
      request: {
        get: async url => {
          requestedUrl = url
          return { json: async () => ({ err_no: 0 }) }
        },
      },
    }),
  }

  assert.deepEqual(await request(page, '/user_api/v1/user/get'), { err_no: 0 })
  assert.equal(requestedUrl, 'https://api.juejin.cn/user_api/v1/user/get')
})

test('等待幸运值页面数据刷新', async () => {
  let text = '幸运值 0/6000'
  const page = {
    getByText: () => ({ first: () => ({ waitFor: async () => {} }) }),
    locator: () => ({ innerText: async () => text }),
    waitForFunction: async () => {
      text = '幸运值 266/6000'
    },
  }

  assert.equal(await getLuckyValue(page), 266)
})

test('等待页面操作按钮渲染', async () => {
  let visible = false
  const button = {
    isVisible: async () => visible,
    waitFor: async () => {
      visible = true
    },
  }
  const page = {
    getByRole: () => ({ first: () => button }),
    getByText: () => {
      throw new Error('真实按钮渲染后不应使用文本兜底')
    },
  }

  assert.equal(await findAction(page, /免费抽奖/), button)
})
