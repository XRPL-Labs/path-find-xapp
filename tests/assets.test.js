import { describe, expect, it, vi } from 'vitest'
import { createAssetResolver, getOfferIssuer } from '../src/utils/assets.js'

const issuer = 'rIssuer111111111111111111111111111'
const poolIssuer = 'rPool22222222222222222222222222222'
const code = Buffer.from('RLUSD').toString('hex').padEnd(40, '0').toUpperCase()
const lp = '03' + 'A1'.repeat(19)
const metadata = { details: { ripple: { name: 'Ripple', avatar: 'https://assets.test/ripple.png', shortlist: 0, currencies: {
  [code]: { currency: code, issuer, name: 'Ripple USD', avatar: 'https://assets.test/rlusd.png' }
} } } }
const amm = { amm: { amount: '1000000', amount2: { currency: code, issuer, value: '1' }, lp_token: { currency: lp, issuer: poolIssuer } } }

function create(options = {}) {
  return createAssetResolver({
    getNetwork: () => 'XRPL', getNativeCurrency: () => 'XRP', nativeIcons: { XRP: 'xrp.png', XAH: 'xah.png' },
    loadIssuer: async () => metadata, getAmmInfo: async () => amm, ...options
  })
}

describe('Xaman asset metadata and AMM labels', () => {
  it('resolves the real issuance from computed path account steps instead of the payer placeholder', () => {
    const option = { source_amount: { currency: code, issuer: 'rPayer' }, paths_computed: [[{ type: 48, currency: code }, { type: 1, account: issuer }]] }
    expect(getOfferIssuer(option)).toBe(issuer)
    expect(option.source_amount.issuer).toBe('rPayer')
  })
  it('never presents an unresolved payer placeholder as the asset issuer', () => {
    expect(getOfferIssuer({ source_amount: { issuer: 'rPayer' }, paths_computed: [[{ type: 48 }]] })).toBe(null)
    expect(getOfferIssuer({ source_amount: { issuer: 'rDestination' }, paths_computed: [[{ type: 48 }]] })).toBe(null)
    expect(getOfferIssuer({ source_amount: { issuer }, paths_computed: [] }, issuer)).toBe(issuer)
  })
  it('uses token name, issuer name and token-specific artwork even outside the shortlist', async () => {
    const resolver = create()
    const token = await resolver.ready(code, issuer)
    expect(token).toMatchObject({ name: 'Ripple USD', code: 'RLUSD', issuerName: 'Ripple', icon: 'https://assets.test/rlusd.png', issuerIcon: 'https://assets.test/ripple.png' })
    expect(token.currency).toBe(code)
    expect(token.issuer).toBe(issuer)
  })
  it('resolves pool assets using amm_info and retains both token icons', async () => {
    const getAmmInfo = vi.fn(async () => amm)
    const resolver = create({ getAmmInfo })
    const token = await resolver.ready(lp, poolIssuer)
    await resolver.ready(code, issuer)
    expect(token.name).toBe('XRP / RLUSD')
    expect(token.pair.map(asset => asset.icon)).toEqual(['xrp.png', 'https://assets.test/rlusd.png'])
    expect(getAmmInfo).toHaveBeenCalledWith(poolIssuer, 'XRPL')
    expect(token.currency).toBe(lp)
  })
  it.each(['currency', 'issuer'])('rejects a pool with mismatched %s', async field => {
    const wrong = { amm: { ...amm.amm, lp_token: { ...amm.amm.lp_token, [field]: 'wrong' } } }
    const token = await create({ getAmmInfo: async () => wrong }).ready(lp, poolIssuer)
    expect(token.name).toMatch(/^LP /)
    expect(token.pair).toEqual([])
    expect(token.name).not.toContain('�')
  })
  it('metadata and ledger failures retain readable labels without breaking the caller', async () => {
    const resolver = create({ loadIssuer: async () => { throw new Error('Unavailable') }, getAmmInfo: async () => { throw new Error('Offline') } })
    expect((await resolver.ready(code, issuer)).name).toBe('RLUSD')
    expect((await resolver.ready(lp, poolIssuer)).name).toMatch(/^LP /)
  })
  it('caches issuer and pool lookups across UI components', async () => {
    const loadIssuer = vi.fn(async () => metadata)
    const getAmmInfo = vi.fn(async () => amm)
    const resolver = create({ loadIssuer, getAmmInfo })
    const first = resolver.get(lp, poolIssuer)
    expect(resolver.get(lp, poolIssuer)).toBe(first)
    await resolver.ready(lp, poolIssuer)
    await Promise.all([resolver.ready(code, issuer), resolver.ready('USD', issuer)])
    expect(loadIssuer.mock.calls.filter(([value]) => value === issuer)).toHaveLength(1)
    expect(getAmmInfo).toHaveBeenCalledTimes(1)
  })
  it('scopes metadata caches to the active network and uses its native asset for pool reserves', async () => {
    let network = 'XRPL'
    const loadIssuer = vi.fn(async () => metadata)
    const resolver = create({ getNetwork: () => network, getNativeCurrency: () => network === 'XAHAU' ? 'XAH' : 'XRP', loadIssuer })
    const xrpl = await resolver.ready(lp, poolIssuer)
    network = 'XAHAU'
    const xahau = await resolver.ready(lp, poolIssuer)
    expect(xrpl.name).toBe('XRP / RLUSD')
    expect(xahau.name).toBe('XAH / RLUSD')
    expect(xahau.pair[0].icon).toBe('xah.png')
    expect(xahau).not.toBe(xrpl)
    expect(loadIssuer.mock.calls.filter(([value]) => value === poolIssuer)).toEqual([[poolIssuer, 'XRPL'], [poolIssuer, 'XAHAU']])
  })
  it('bounds concurrent metadata requests for accounts with many trustlines', async () => {
    let active = 0
    let peak = 0
    const resolver = create({ loadIssuer: async () => {
      active++
      peak = Math.max(peak, active)
      await new Promise(resolve => setTimeout(resolve, 2))
      active--
      return { details: {} }
    } })
    await Promise.all(Array.from({ length: 12 }, (_, i) => resolver.ready('USD', issuer + i)))
    expect(peak).toBeLessThanOrEqual(4)
  })
})

it('caches backend curated order per network and falls back safely on failure', async () => {
  let network = 'XRPL'
  const loadCurated = vi.fn(async () => { throw new Error('Unavailable') })
  const resolver = create({ getNetwork: () => network, loadCurated })
  expect((await resolver.readyCurated()).order).toEqual({})
  await resolver.readyCurated()
  expect(loadCurated).toHaveBeenCalledTimes(1)
  network = 'XAHAU'
  await resolver.readyCurated()
  expect(loadCurated.mock.calls).toEqual([['XRPL'], ['XAHAU']])
})
