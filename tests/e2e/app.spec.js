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
async function dismissQuantity(page) {
  const input = page.getByRole('textbox')
  if (await input.count() && await input.evaluate(element => element === document.activeElement)) {
    await page.locator('#account-heading').click()
    await expect(input).not.toBeFocused()
    await page.waitForTimeout(120)
  }
}
async function choose(page, name) {
  await dismissQuantity(page)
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
      await dismissQuantity(page)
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
  await dismissQuantity(page)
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
  await expect(page.getByRole('dialog').getByRole('button').last()).toBeFocused()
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
    await dismissQuantity(page)
    await page.getByRole('button', { name: 'Pay now!' }).first().click()
    await expect(input).toHaveValue('')
    expect(payments[0].txjson.Amount).toBe('1234567')
    await page.getByRole('button', { name: 'Switch account' }).click()
    await expect(page.locator('.account-address')).toContainText(OTHER_ACCOUNT)
    // The account label updates before ledger resubscription finishes.
    await expect(page.locator('.loading-overlay')).toHaveCount(0)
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
  // Opening the error dialog blurs the amount field and starts the UI guard.
  await page.waitForTimeout(120)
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
    await page.waitForTimeout(120)
    await input.tap()
    await page.locator('#view').tap({ position: { x: 385, y: 795 } })
    await expect(input).not.toBeFocused()
    await page.waitForTimeout(120)
    await input.tap()
    await input.press('Enter')
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue('5')
  })

  test('the first tap on a control while typing only dismisses the keyboard', async ({ page }) => {
    const { payments } = await open(page)
    const input = page.getByRole('textbox')
    const picker = page.getByRole('button', { name: 'Select currency' })
    await input.tap()
    await picker.tap()
    await expect(input).not.toBeFocused()
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await page.waitForTimeout(120)
    await picker.tap()
    await expect(page.getByRole('dialog')).toBeVisible()
    await expect(picker).toHaveAttribute('aria-expanded', 'true')
    await page.getByRole('dialog').getByRole('button', { name: 'RLUSD', exact: true }).tap()
    await expect(picker).toHaveAttribute('aria-expanded', 'false')
    await input.tap()
    await page.locator('#destination-selector').tap()
    await expect(page.locator('#destination-name')).toHaveText('Me')
    await expect(input).not.toBeFocused()
    await page.waitForTimeout(120)
    await page.locator('#destination-selector').tap()
    await expect(page.locator('#destination-name')).toHaveText('Atlantis')
    await input.tap()
    await input.fill('5')
    await expect(page.getByRole('button', { name: 'Pay now!' }).first()).toBeVisible()
    await page.getByRole('button', { name: 'Pay now!' }).first().tap()
    await expect(input).not.toBeFocused()
    await expect(input).toHaveValue('5')
    expect(payments).toHaveLength(0)
    await page.waitForTimeout(120)
    await page.getByRole('button', { name: 'Pay now!' }).first().tap()
    await expect(input).toHaveValue('')
    expect(payments[0].txjson.Amount).toEqual({ currency: RLUSD, issuer: ISSUER, value: '5' })
  })

  test('immediate refocus and click-through are suppressed during keyboard dismissal', async ({ page }) => {
    await open(page)
    await page.getByRole('textbox').tap()
    const state = await page.evaluate(() => {
      const input = document.getElementById('receive-quantity')
      const outside = document.getElementById('account-heading')
      outside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true }))
      input.focus()
      const click = new MouseEvent('click', { bubbles: true, cancelable: true })
      document.getElementById('receive-currency').dispatchEvent(click)
      return { focused: document.activeElement === input, clickBlocked: click.defaultPrevented }
    })
    expect(state).toEqual({ focused: false, clickBlocked: true })
    await expect(page.getByRole('dialog')).toHaveCount(0)
  })
})

test('token icons and issuer names appear in the picker, amount and offers', async ({ page }) => {
  const { metadataRequests } = await open(page)
  await dismissQuantity(page)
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
  await dismissQuantity(page)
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
  await dismissQuantity(page)
  await page.getByRole('button', { name: 'Pay now!' }).last().click()
  await expect(page.getByRole('textbox')).toHaveValue('')
  expect(payments[0].txjson.Amount).toEqual({ currency: LP_TOKEN, issuer: POOL_ISSUER, value: '5' })
  expect(payments[0].txjson.SendMax).toEqual({ currency: LP_TOKEN, issuer: POOL_ISSUER, value: '1.5' })
})

test('unavailable or mismatched AMM metadata stays readable and does not block selection', async ({ page }) => {
  await open(page, { pools: true, poolMismatch: true, metadataFailure: true })
  await dismissQuantity(page)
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

test('receive token identities are vertically centered with the amount', async ({ page }) => {
  await open(page, { pools: true })
  for (const width of [320, 390, 430]) {
    await page.setViewportSize({ width, height: 800 })
    for (const name of ['XRP', 'RLUSD', 'XRP / RLUSD']) {
      await choose(page, name)
      const geometry = await page.locator('.input-label').evaluate(field => {
        const center = element => {
          const rect = element.getBoundingClientRect()
          return rect.top + rect.height / 2
        }
        return {
          field: center(field), input: center(field.querySelector('input')),
          identity: center(field.querySelector('.token-identity')),
          icon: center(field.querySelector('.token-identity > .token-avatar'))
        }
      })
      expect(Math.abs(geometry.input - geometry.field)).toBeLessThan(1)
      expect(Math.abs(geometry.identity - geometry.field)).toBeLessThan(1)
      expect(Math.abs(geometry.icon - geometry.field)).toBeLessThan(1)
    }
  }
})

test('destination avatar comes from the Xaman backend, aligns left, and follows destination changes', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await open(page)
  const avatar = page.locator('#destination-selector .destination-avatar img')
  await expect(avatar).toHaveAttribute('src', `https://xaman.app/avatar/${ACCOUNT}_180_50.png`)
  await expect.poll(() => avatar.evaluate(image => image.complete && image.naturalWidth > 0)).toBe(true)
  const geometry = await page.locator('#destination-selector').evaluate(button => {
    const avatar = button.querySelector('.destination-avatar').getBoundingClientRect()
    const details = button.querySelector('.destination-details').getBoundingClientRect()
    return { avatarRight: avatar.right, detailsLeft: details.left, offset: Math.abs(avatar.top + avatar.height / 2 - details.top - details.height / 2) }
  })
  expect(geometry.avatarRight).toBeLessThan(geometry.detailsLeft)
  expect(geometry.offset).toBeLessThan(1)
  await page.screenshot({ path: testInfo.outputPath('destination-avatar-native-token.png'), fullPage: true })
  await page.locator('#destination-selector').click()
  await expect(page.locator('#destination-name')).toHaveText('Atlantis')
  await expect(avatar).toHaveAttribute('src', `https://xaman.app/avatar/${DESTINATION}_180_50.png`)
})

test('missing destination artwork has a compact fallback and leaves destination selection usable', async ({ page }) => {
  await open(page, { avatarFailure: true })
  await expect(page.locator('#destination-selector .destination-avatar svg')).toBeVisible()
  await page.locator('#destination-selector').click()
  await expect(page.locator('#destination-name')).toHaveText('Atlantis')
  await expect(page.locator('#destination-selector .destination-avatar svg')).toBeVisible()
})

test('ordinary tokens never substitute an issuer account photo for missing asset artwork', async ({ page }) => {
  await open(page, { noTokenArtwork: true, pools: true })
  await choose(page, 'RLUSD')
  const image = page.locator('#receive-currency img')
  await expect(image).toHaveClass('token-fallback')
  await expect(image).not.toHaveAttribute('src', 'https://assets.test/first-issuer.svg')
  await expect(page.locator('#receive-currency .token-issuer')).toHaveText('First issuer')
  await choose(page, 'XRP / RLUSD')
  // Match Xaman's getLpAssetPair: only paired AMM artwork permits issuer fallback.
  await expect(page.locator('#receive-currency .token-pair img').last()).toHaveAttribute('src', 'https://assets.test/first-issuer.svg')
})

test('offer identities use the actual path issuance rather than a source-account placeholder', async ({ page }) => {
  const { payments, metadataRequests } = await open(page, { pools: true, poolOffer: true, senderAsIssuer: true })
  await page.getByRole('textbox').fill('5')
  await expect(page.getByRole('button', { name: 'Pay now!' })).toHaveCount(5)
  const offer = page.locator('.listitem').filter({ has: page.getByText('RLUSD', { exact: true }) })
  await expect(offer.locator('.token-issuer')).toHaveText('First issuer')
  await expect(offer.locator('img')).toHaveAttribute('src', 'https://assets.test/rlusd.svg')
  await expect(page.locator('.offer-list').getByText('XRP / RLUSD', { exact: true })).toBeVisible()
  expect(metadataRequests.some(url => new URL(url).searchParams.get('issuer') === ACCOUNT)).toBe(false)
  await dismissQuantity(page)
  await offer.getByRole('button', { name: 'Pay now!' }).click()
  await expect(page.getByRole('textbox')).toHaveValue('')
  expect(payments[0].txjson.SendMax).toEqual({ currency: RLUSD, issuer: ACCOUNT, value: '4' })
  expect(payments[0].txjson.Paths).toEqual([[{ type: 1, account: ISSUER }]])
})

test('currency and issuer choices follow the backend curated order', async ({ page }) => {
  await open(page, { curatedCurrencyOrder: ['USD', RLUSD], curatedIssuerOrder: ['second', 'first'] })
  await page.getByRole('button', { name: 'Select currency' }).click()
  const list = page.getByRole('dialog').locator('.currency-option')
  await expect.poll(() => list.evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')))).toEqual(['XRP', 'USD', 'RLUSD', 'FLR', 'Opulence', 'TwentyCharacterToken'])
  await page.getByRole('dialog').getByRole('button', { name: 'USD', exact: true }).click()
  await expect.poll(() => list.evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-label')))).toEqual(['Second issuer', 'First issuer'])
})

test('the picker filters partial token, code, issuer and pool names and resets on reopening', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await open(page, { pools: true })
  await page.getByRole('button', { name: 'Select currency' }).click()
  const dialog = page.getByRole('dialog')
  const filter = dialog.getByRole('searchbox', { name: 'Filter tokens or issuers' })
  await expect(filter).toBeVisible()
  await filter.fill('  uSd  ')
  await expect(dialog.locator('.currency-option')).toHaveCount(3)
  await expect(dialog.getByRole('button', { name: 'RLUSD', exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'USD', exact: true })).toBeVisible()
  await expect(dialog.getByRole('button', { name: 'XRP / RLUSD', exact: true })).toBeVisible()
  await filter.fill('lenC')
  await expect(dialog.locator('.currency-option')).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: 'Opulence', exact: true })).toBeVisible()
  await filter.fill('missing-token')
  await expect(dialog.getByRole('status')).toHaveText('No matching currencies')
  await filter.fill('second')
  await expect(dialog.locator('.currency-option')).toHaveCount(1)
  await dialog.getByRole('button', { name: 'USD', exact: true }).click()
  await expect(dialog.locator('.currency-option')).toHaveCount(1)
  await expect(dialog.getByRole('button', { name: 'Second issuer' })).toBeVisible()
  await filter.fill('first')
  await expect(dialog.getByRole('button', { name: 'First issuer' })).toBeVisible()
  await filter.fill('')
  await expect(dialog.locator('.currency-option')).toHaveCount(2)
  await dialog.getByRole('button', { name: 'Second issuer' }).click()
  await page.getByRole('button', { name: 'Select currency' }).click()
  await expect(filter).toHaveValue('')
  await expect(dialog.locator('.currency-option')).toHaveCount(7)
  await filter.fill('usd')
  await page.screenshot({ path: testInfo.outputPath('filtered-curated-picker.png') })
})

test('offer amounts always sit below token details in bold blue and payments use blue buttons', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await open(page, { pools: true, poolOffer: true })
  await page.getByRole('textbox').fill('5')
  await expect(page.getByRole('button', { name: 'Pay now!' })).toHaveCount(4)
  await page.mouse.move(0, 0)
  for (const item of await page.locator('.listitem').all()) {
    const result = await item.evaluate(row => {
      const amount = row.querySelector('.offer-amount')
      const name = row.querySelector('.token-name')
      const button = row.querySelector('button')
      const style = getComputedStyle(amount)
      return { below: amount.getBoundingClientRect().top >= name.getBoundingClientRect().bottom, weight: Number(style.fontWeight), color: style.color, buttonColor: getComputedStyle(button).color, buttonBackground: getComputedStyle(button).backgroundColor }
    })
    expect(result.below).toBe(true)
    expect(result.weight).toBeGreaterThanOrEqual(700)
    expect(result.color).toBe('rgb(48, 82, 255)')
    expect(result.buttonBackground).toBe(result.color)
    expect(result.buttonColor).toBe('rgb(255, 255, 255)')
  }
})

for (const fewLines of [false, true]) {
  test(`the picker stays top aligned and steady when filtering ${fewLines ? 'a few' : 'many'} tokens`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 800 })
    await open(page, { fewLines, tokenCount: fewLines ? 0 : 24 })
    await page.getByRole('button', { name: 'Select currency' }).click()
    const dialog = page.getByRole('dialog')
    const filter = dialog.getByRole('searchbox')
    const options = dialog.locator('.currency-option')
    await expect(options).toHaveCount(fewLines ? 2 : 25)
    const panelBounds = await dialog.boundingBox()
    const filterBounds = await filter.boundingBox()
    expect(panelBounds.y).toBe(16)
    expect(panelBounds.height).toBe(576)
    for (const query of [fewLines ? 'rlus' : 'Token12', 'missing-token', '']) {
      await filter.fill(query)
      await expect(options).toHaveCount(query === 'missing-token' ? 0 : query ? 1 : fewLines ? 2 : 25)
      expect(await dialog.boundingBox()).toEqual(panelBounds)
      expect(await filter.boundingBox()).toEqual(filterBounds)
    }
    await options.last().scrollIntoViewIfNeeded()
    expect(await filter.boundingBox()).toEqual(filterBounds)
    await filter.fill('missing-token')
    await page.screenshot({ path: testInfo.outputPath('steady-empty-picker.png') })
  })
}

test('the picker fits the keyboard visual viewport and keeps the search above scrollable results', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await open(page, { tokenCount: 24 })
  await page.getByRole('button', { name: 'Select currency' }).click()
  const dialog = page.getByRole('dialog')
  const filter = dialog.getByRole('searchbox')
  await filter.focus()
  // Reproduce a mobile keyboard resizing/panning only the visual viewport.
  await page.evaluate(() => {
    Object.defineProperties(window.visualViewport, {
      height: { configurable: true, value: 360 },
      offsetTop: { configurable: true, value: 48 }
    })
    window.visualViewport.dispatchEvent(new Event('resize'))
  })
  await expect.poll(async () => (await dialog.boundingBox()).y).toBe(64)
  const bounds = await dialog.boundingBox()
  expect(bounds.y + bounds.height).toBeLessThanOrEqual(48 + 360 - 16)
  const filterBounds = await filter.boundingBox()
  expect(filterBounds.y + filterBounds.height).toBeLessThan(bounds.y + bounds.height)
  await dialog.locator('.currency-option').last().scrollIntoViewIfNeeded()
  expect(await filter.boundingBox()).toEqual(filterBounds)
  await expect(filter).toBeFocused()
  await filter.fill('missing-token')
  await expect(dialog.getByRole('status')).toHaveText('No matching currencies')
  expect(await dialog.boundingBox()).toEqual(bounds)
  expect(await filter.boundingBox()).toEqual(filterBounds)
  await page.screenshot({ path: testInfo.outputPath('keyboard-viewport-picker.png') })
  await page.evaluate(() => {
    delete window.visualViewport.height
    delete window.visualViewport.offsetTop
    window.visualViewport.dispatchEvent(new Event('scroll'))
  })
  await expect.poll(async () => (await dialog.boundingBox()).y).toBe(16)
  expect((await dialog.boundingBox()).height).toBe(576)
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Select currency' })).toBeFocused()
})
