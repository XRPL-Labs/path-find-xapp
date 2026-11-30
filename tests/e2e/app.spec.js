import { test, expect } from '@playwright/test'
import { wallet, ACCOUNT, DESTINATION, OTHER_ACCOUNT, ISSUER, RLUSD, LP_TOKEN, POOL_ISSUER } from './wallet.js'

test.beforeEach(async ({ page }) => {
  page.on('pageerror', error => { throw error })
})

async function open(page, options = {}, theme = 'LIGHT') {
  const state = await wallet(page, options)
  await page.goto('/?xAppToken=test-ott&xAppStyle=' + theme)
  await expect(page.getByRole('button', { name: 'Switch account' })).toBeVisible()
  return state
}
async function choose(page, name) {
  await page.getByRole('button', { name: 'Select currency' }).click()
  await page.getByRole('dialog').getByRole('button', { name, exact: true }).click()
}

test('legacy production settings use the original authorization endpoint and public API key', async ({ page }) => {
  const { authorizations } = await open(page)
  expect(authorizations).toHaveLength(1)
  expect(authorizations[0]).toMatchObject({
    url: 'https://xaman.app/api/v1/xapp-jwt/authorize',
    headers: { 'x-api-key': 'test-public-xapp-key', 'x-api-ott': 'test-ott' }
  })
})

test('Try again recovers from an authorization failure and finishes startup', async ({ page }) => {
  const { authorizations } = await wallet(page, { authFailures: 1 })
  await page.goto('/?xAppToken=test-ott&xAppStyle=LIGHT')
  await expect(page.getByText('Failed to fetch your Xaman data', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Try again', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Switch account' })).toBeVisible()
  expect(authorizations).toHaveLength(2)
})

test('token names align with icons and fit at mobile widths in every theme', async ({ page }, testInfo) => {
  await open(page)
  for (const theme of ['LIGHT', 'DARK', 'MOONLIGHT', 'ROYAL']) {
    await page.goto('/?xAppToken=test-ott&xAppStyle=' + theme)
    for (const width of [320, 375, 430, 768]) {
      await page.setViewportSize({ width, height: 740 })
      await page.getByRole('button', { name: 'Select currency' }).click()
      const dialog = page.getByRole('dialog')
      let labelLeft
      for (const name of ['XRP', 'RLUSD', 'FLR', 'Opulence', 'TwentyCharacterToken']) {
        const option = dialog.getByRole('button', { name, exact: true })
        await expect(option).toBeVisible()
        const geometry = await option.evaluate(el => {
          const label = el.querySelector('.token-name')
          return { left: label.getBoundingClientRect().left, overflow: el.scrollWidth > el.clientWidth || label.scrollWidth > label.clientWidth, text: label.textContent }
        })
        expect(geometry.text).toBe(name)
        labelLeft ??= geometry.left
        expect(Math.abs(geometry.left - labelLeft)).toBeLessThan(1)
        expect(geometry.overflow).toBe(false)
      }
      if (theme === 'LIGHT' && width === 375) await page.screenshot({ path: testInfo.outputPath('currency-selector.png') })
      await dialog.getByRole('button', { name: 'Close', exact: true }).click()
      await choose(page, 'TwentyCharacterToken')
      await page.getByRole('textbox', { name: 'Recipient will receive:' }).fill('5')
      const currency = page.locator('#receive-currency .token-name')
      await expect(currency).toHaveText('TwentyCharacterToken')
      expect(await currency.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true)
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
      await expect(page.getByRole('button', { name: 'Pay now!' }).first()).toBeVisible()
      if (width === 375 && ['LIGHT', 'MOONLIGHT'].includes(theme)) await page.screenshot({ path: testInfo.outputPath('payment-' + theme.toLowerCase() + '.png'), fullPage: true })
    }
  }
})

test('selecting a token, recipient and offer preserves raw currency codes in the signed payment', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 800 })
  const { requests, payments } = await open(page)
  await page.locator('#destination-selector').click()
  await expect(page.locator('#destination-name')).toHaveText('Atlantis')
  await choose(page, 'RLUSD')
  await page.getByRole('textbox', { name: 'Recipient will receive:' }).fill('5,25')
  await expect(page.getByRole('button', { name: 'Pay now!' })).toHaveCount(3)
  const search = requests.findLast(r => r.subcommand === 'create')
  expect(search).toMatchObject({ source_account: ACCOUNT, destination_account: DESTINATION, destination_amount: { currency: RLUSD, issuer: ISSUER, value: '5.25' } })
  await page.screenshot({ path: testInfo.outputPath('rlusd-payment.png'), fullPage: true })
  await page.getByRole('button', { name: 'Pay now!' }).first().click()
  await expect(page.getByRole('textbox')).toHaveValue('')
  expect(payments[0]).toEqual({ user_token: 'test-ott', txjson: { TransactionType: 'Payment', Account: ACCOUNT, Destination: DESTINATION, SendMax: '5312475', Amount: { currency: RLUSD, value: '5.25', issuer: ISSUER }, Paths: [[{ currency: 'XRP' }]], Flags: 131072 } })
  expect(await page.evaluate(() => window.nativeCommands.some(c => c.command === 'txDetails' && c.tx === 'TEST_TRANSACTION'))).toBe(true)
})

test('multiple issuers, keyboard dismissal and reopening work', async ({ page }) => {
  await open(page)
  const trigger = page.getByRole('button', { name: 'Select currency' })
  await trigger.click()
  await page.getByRole('dialog').getByRole('button', { name: 'USD', exact: true }).click()
  await expect(page.getByRole('dialog').getByRole('button', { name: 'First issuer' })).toBeVisible()
  await page.getByRole('button', { name: 'Second issuer' }).click()
  await expect(page.locator('#receive-currency .token-name')).toHaveText('USD')
  await trigger.click()
  await page.keyboard.press('Shift+Tab')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'USD', exact: true })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('dialog').getByRole('button', { name: 'Close', exact: true })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(trigger).toBeFocused()
  await trigger.click()
  await expect(page.getByRole('heading', { name: 'Select currency', exact: true })).toBeVisible()
})

for (const xahau of [false, true]) {
  test(`native ${xahau ? 'XAH' : 'XRP'} amount conversion and account switching`, async ({ page }) => {
    const { requests, payments } = await open(page, { xahau })
    await expect(page.locator('#receive-currency .token-name')).toHaveText(xahau ? 'XAH' : 'XRP')
    const input = page.getByRole('textbox')
    await input.fill('1.234567')
    await expect(page.getByRole('button', { name: 'Pay now!' }).first()).toBeVisible()
    expect(requests.findLast(r => r.subcommand === 'create').destination_amount).toBe('1234567')
    await page.getByRole('button', { name: 'Pay now!' }).first().click()
    await expect(input).toHaveValue('')
    expect(payments[0].txjson.Amount).toBe('1234567')
    await page.getByRole('button', { name: 'Switch account' }).click()
    await expect(page.locator('.account-address')).toContainText(OTHER_ACCOUNT)
    expect(payments[1].txjson).toEqual({ TransactionType: 'SignIn' })
    expect(requests.some(r => r.command === 'unsubscribe' && r.accounts.includes(ACCOUNT))).toBe(true)
    expect(requests.some(r => r.command === 'subscribe' && r.accounts?.includes(OTHER_ACCOUNT))).toBe(true)
  })
}

test('clearing an amount cancels its debounced search', async ({ page }) => {
  const { requests } = await open(page)
  await page.getByRole('textbox').fill('5')
  await page.getByRole('textbox').fill('')
  await page.waitForTimeout(350)
  expect(requests.filter(r => r.subcommand === 'create')).toHaveLength(0)
  await expect(page.getByRole('status')).toHaveText('Set a value and currency above')
})

test('cancelled destination selection leaves the previous recipient usable', async ({ page }) => {
  const { requests } = await open(page, { cancelDestination: true })
  await page.locator('#destination-selector').click()
  await expect(page.locator('#destination-address')).toHaveText(ACCOUNT)
  await page.getByRole('textbox').fill('2')
  await expect(page.getByRole('button', { name: 'Pay now!' }).first()).toBeVisible()
  expect(requests.findLast(r => r.subcommand === 'create').destination_account).toBe(ACCOUNT)
})

test('unactivated accounts keep their existing state', async ({ page }) => {
  await open(page, { unactivated: true })
  await expect(page.getByRole('heading', { name: 'Account is not active' })).toBeVisible()
})

test('no offers keeps its existing state', async ({ page }) => {
  await open(page, { noOffers: true })
  await page.getByRole('textbox').fill('3')
  await expect(page.getByRole('status')).toHaveText('No Available Offers, reduce quantity or change currency')
})

test('typing a decimal point keeps the pending amount search', async ({ page }) => {
  await open(page)
  const input = page.getByRole('textbox')
  await input.fill('5')
  await input.press('.')
  await expect(page.getByRole('button', { name: 'Pay now!' }).first()).toBeVisible()
})

test('late path responses cannot restore offers after the amount is cleared', async ({ page }) => {
  const { requests } = await open(page, { pathDelay: 300 })
  const input = page.getByRole('textbox')
  await input.fill('5')
  await expect.poll(() => requests.filter(r => r.subcommand === 'create').length).toBe(1)
  await input.fill('')
  await page.waitForTimeout(400)
  await expect(page.getByRole('button', { name: 'Pay now!' })).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveText('Set a value and currency above')
})

test('accounts with too many trustlines keep their existing message', async ({ page }) => {
  await open(page, { manyLines: true })
  await expect(page.getByRole('heading', { name: 'Exceeded max of 88 trustlines or more' })).toBeVisible()
})

test('path errors show a closable message', async ({ page }) => {
  await open(page, { pathError: true })
  await page.getByRole('textbox').fill('3')
  await expect(page.getByRole('dialog')).toContainText('Invalid parameters')
  await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
})

test.describe('touch input dismissal', () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 800 } })

  test('outside taps and Done blur the receive input without changing the amount', async ({ page }) => {
    await open(page)
    const input = page.getByRole('textbox')
    await input.tap()
    await input.fill('5')
    await expect(input).toBeFocused()
    await page.locator('#account-heading').tap()
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue('5')
    await input.tap()
    await page.locator('#view').tap({ position: { x: 385, y: 795 } })
    await expect(input).not.toBeFocused()
    await input.tap()
    await input.press('Enter')
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue('5')
  })

  test('tapping controls while typing still opens the picker, selects a recipient, and pays', async ({ page }) => {
    const { payments } = await open(page)
    const input = page.getByRole('textbox')
    await input.tap()
    await page.getByRole('button', { name: 'Select currency' }).tap()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(input).not.toBeFocused()
    await page.getByRole('dialog').getByRole('button', { name: 'RLUSD', exact: true }).tap()
    await input.tap()
    await page.locator('#destination-selector').tap()
    await expect(page.locator('#destination-name')).toHaveText('Atlantis')
    await input.tap()
    await input.fill('5')
    await expect(page.getByRole('button', { name: 'Pay now!' }).first()).toBeVisible()
    await expect(input).toBeFocused()
    await page.getByRole('button', { name: 'Pay now!' }).first().tap()
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue('')
    expect(payments[0].txjson.Amount).toEqual({ currency: RLUSD, issuer: ISSUER, value: '5' })
  })
})

test('token icons and issuer names appear in the picker, amount and offers', async ({ page }) => {
  const { metadataRequests } = await open(page)
  await page.getByRole('button', { name: 'Select currency' }).click()
  const option = page.getByRole('dialog').getByRole('button', { name: 'RLUSD', exact: true })
  await expect(option.locator('.token-issuer')).toHaveText('First issuer')
  await expect(option.locator('img')).toHaveAttribute('src', 'https://assets.test/rlusd.svg')
  await option.click()
  await expect(page.locator('#receive-currency .token-issuer')).toHaveText('First issuer')
  await expect(page.locator('#receive-currency img')).toHaveAttribute('src', 'https://assets.test/rlusd.svg')
  await page.getByRole('textbox').fill('5')
  await expect(page.locator('.offer-list .token-issuer').first()).toHaveText('First issuer')
  expect(metadataRequests.filter(url => new URL(url).searchParams.get('issuer') === ISSUER)).toHaveLength(1)
})

test('AMM tokens show the verified pair and token icons, retaining ledger codes in payments', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 800 })
  const { requests, payments } = await open(page, { pools: true, poolOffer: true })
  await page.getByRole('button', { name: 'Select currency' }).click()
  const pool = page.getByRole('dialog').getByRole('button', { name: 'XRP / RLUSD', exact: true })
  await expect(pool).toBeVisible()
  await expect(pool.locator('.token-pair > .token-avatar')).toHaveCount(2)
  await expect(pool.locator('img').last()).toHaveAttribute('src', 'https://assets.test/rlusd.svg')
  await pool.click()
  await expect(page.locator('#receive-currency .token-name')).toHaveText('XRP / RLUSD')
  await page.getByRole('textbox').fill('5')
  await expect(page.getByRole('button', { name: 'Pay now!' })).toHaveCount(4)
  await expect(page.locator('.offer-list').getByText('XRP / RLUSD', { exact: true })).toBeVisible()
  await page.screenshot({ path: testInfo.outputPath('amm-pool.png'), fullPage: true })
  expect(requests.filter(request => request.command === 'amm_info')).toHaveLength(1)
  expect(requests.findLast(request => request.subcommand === 'create').destination_amount).toEqual({ currency: LP_TOKEN, issuer: POOL_ISSUER, value: '5' })
  await page.getByRole('button', { name: 'Pay now!' }).last().click()
  await expect(page.getByRole('textbox')).toHaveValue('')
  expect(payments[0].txjson.Amount).toEqual({ currency: LP_TOKEN, issuer: POOL_ISSUER, value: '5' })
  expect(payments[0].txjson.SendMax).toEqual({ currency: LP_TOKEN, issuer: POOL_ISSUER, value: '1.5' })
})

test('unavailable or mismatched AMM metadata stays readable and does not block selection', async ({ page }) => {
  await open(page, { pools: true, poolMismatch: true, metadataFailure: true })
  await page.getByRole('button', { name: 'Select currency' }).click()
  const pool = page.getByRole('dialog').getByRole('button', { name: /^LP / })
  await expect(pool).toBeVisible()
  await expect(pool).not.toContainText('�')
  await expect(pool).not.toContainText('XRP / RLUSD')
  await pool.click()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(page.locator('#receive-currency .token-name')).toHaveText(/^LP /)
  await page.getByRole('textbox').fill('5')
  await expect(page.getByRole('button', { name: 'Pay now!' }).first()).toBeVisible()
})
