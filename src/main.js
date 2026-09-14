const { chromium } = require('playwright')
const pushMessage = require('./utils/pushMessage.js')
const { COOKIE } = require('./ENV.js')

const growth = {
  userName: '',
  checkedIn: false,
  incrPoint: 0,
  sumPoint: 0,
  contCount: 0,
  sumCount: 0,
  luckyValue: 0,
  freeCount: 0,
  freeDrawed: false,
  lotteryName: '',
}

const parseCookies = cookie => {
  if (!cookie?.trim()) {
    throw new Error('缺少 COOKIE')
  }

  return cookie.split(/;\s*/).map(item => {
    const separator = item.indexOf('=')
    if (separator < 1) {
      throw new Error('COOKIE 格式错误')
    }

    return {
      name: item.slice(0, separator),
      value: item.slice(separator + 1),
      domain: '.juejin.cn',
      path: '/',
      secure: true,
      sameSite: 'Lax',
    }
  })
}

const parseLuckyValue = text => {
  const result = text.match(/幸运值[\s\S]{0,80}?(\d+)\s*\/\s*\d+/)
  if (!result) {
    throw new Error('未找到幸运值')
  }
  return Number(result[1])
}

const request = async (page, path) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.waitForLoadState('domcontentloaded')
    try {
      return await page.evaluate(
        path => fetch(`https://api.juejin.cn${path}`, { credentials: 'include' }).then(response => response.json()),
        path
      )
    } catch (error) {
      if (attempt || !error.message.includes('Execution context was destroyed')) {
        throw error
      }
    }
  }
}

const findAction = async (page, name) => {
  const button = page.getByRole('button', { name }).first()
  if (await button.isVisible().catch(() => false)) {
    return button
  }

  const text = page.getByText(name).first()
  await text.waitFor({ state: 'visible', timeout: 10000 }).catch(() => {})
  return (await text.isVisible().catch(() => false)) ? text : null
}

const clickAndRead = async (page, action, endpoint) => {
  const response = page.waitForResponse(
    response => response.request().method() === 'POST' && response.url().includes(endpoint)
  )
  await action.click()
  const result = await (await response).json()
  if (result.err_no !== 0) {
    throw new Error(result.err_msg)
  }
  return result.data
}

const getLuckyValue = async page => {
  await page.getByText('幸运值').first().waitFor({ state: 'visible' })
  const readLuckyValue = () => page.locator('body').innerText().then(parseLuckyValue)
  const luckyValue = await readLuckyValue()
  if (luckyValue) {
    return luckyValue
  }

  await page
    .waitForFunction(
      () => {
        const result = document.body.innerText.match(/幸运值[\s\S]{0,80}?(\d+)\s*\/\s*\d+/)
        return result && Number(result[1]) > 0
      },
      undefined,
      { timeout: 10000 }
    )
    .catch(() => {})
  return readLuckyValue()
}

const message = () => `
Hello ${growth.userName}
${growth.checkedIn ? `签到 +${growth.incrPoint} 矿石` : '今日已签到'}
当前矿石数 ${growth.sumPoint}
连续签到天数 ${growth.contCount}
累计签到天数 ${growth.sumCount}
当前幸运值 ${growth.luckyValue}
${growth.freeDrawed ? `免费抽奖 ${growth.lotteryName}` : '今日无免费抽奖次数'}
`.trim()

const main = async () => {
  const browser = await chromium.launch({ headless: false })

  try {
    const context = await browser.newContext()
    await context.addCookies(parseCookies(COOKIE))
    const page = await context.newPage()

    await page.goto('https://juejin.cn/user/center/signin', { waitUntil: 'domcontentloaded' })
    const user = await request(page, '/user_api/v1/user/get')
    if (user.err_no !== 0) {
      throw new Error('COOKIE 已失效')
    }
    growth.userName = user.data.user_name

    const today = await request(page, '/growth_api/v2/get_today_status')
    if (!today.data.check_in_done) {
      const signIn = await findAction(page, /立即签到|去签到|签到/)
      if (!signIn) {
        throw new Error('未找到签到按钮')
      }
      const result = await clickAndRead(page, signIn, '/growth_api/v1/check_in')
      growth.checkedIn = true
      growth.incrPoint = result.incr_point
    }

    await page.goto('https://juejin.cn/user/center/lottery', { waitUntil: 'domcontentloaded' })
    const lotteryConfig = await request(page, '/growth_api/v1/lottery_config/get')
    if (lotteryConfig.err_no !== 0) {
      throw new Error(lotteryConfig.err_msg)
    }
    growth.freeCount = lotteryConfig.data.free_count || 0

    if (growth.freeCount > 0) {
      const draw = await findAction(page, /免费抽奖|立即抽奖|开始抽奖/)
      if (!draw) {
        throw new Error('未找到免费抽奖按钮')
      }
      const result = await clickAndRead(page, draw, '/growth_api/v1/lottery/draw')
      growth.freeDrawed = true
      growth.lotteryName = result.lottery_name
    }

    const [counts, point, luckyValue] = await Promise.all([
      request(page, '/growth_api/v1/get_counts'),
      request(page, '/growth_api/v1/get_cur_point'),
      getLuckyValue(page),
    ])
    growth.contCount = counts.data.cont_count
    growth.sumCount = counts.data.sum_count
    growth.sumPoint = point.data
    growth.luckyValue = luckyValue

    const result = message()
    console.log(`::notice title=掘金任务成功::${result.replace(/\n/g, ' | ')}`)
    pushMessage({ type: 'info', message: result })
  } finally {
    await browser.close()
  }
}

if (require.main === module) {
  main().catch(error => {
    console.error(`::error title=掘金任务失败::${error.message}`)
    pushMessage({ type: 'error', message: error.stack })
    process.exitCode = 1
  })
}

module.exports = { findAction, getLuckyValue, parseCookies, parseLuckyValue, request }
