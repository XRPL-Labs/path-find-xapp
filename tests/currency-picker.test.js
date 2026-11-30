import { describe, expect, it } from 'vitest'
import { assetOrderKey, curatedAssetOrder, matchesAssetFilter } from '../src/utils/currency-picker.js'

const metadata = {
  issuers: ['second', 'first'], currencies: ['USD', 'EUR'],
  details: {
    first: { shortlist: 1, currencies: { EUR: { issuer: 'rFirst', shortlist: 1 }, USD: { issuer: 'rFirst', shortlist: 1 }, XYZ: { issuer: 'rFirst', shortlist: 0 } } },
    second: { shortlist: 1, currencies: { USD: { issuer: 'rSecond', shortlist: 1 } } },
    unlisted: { shortlist: 0, currencies: { ABC: { issuer: 'rOther', shortlist: 1 } } }
  }
}

describe('backend curated order', () => {
  it('uses backend currency and issuer order rather than object insertion order', () => {
    const order = curatedAssetOrder(metadata)
    expect(Object.keys(order)).toEqual([assetOrderKey('USD', 'rSecond'), assetOrderKey('USD', 'rFirst'), assetOrderKey('EUR', 'rFirst')])
  })
  it('never promotes unlisted issuances or another issuer sharing a curated code', () => {
    const order = curatedAssetOrder(metadata)
    expect(order[assetOrderKey('USD', 'rFake')]).toBeUndefined()
    expect(order[assetOrderKey('XYZ', 'rFirst')]).toBeUndefined()
    expect(order[assetOrderKey('ABC', 'rOther')]).toBeUndefined()
  })
  it('uses stable detail order when backend arrays are absent and handles missing metadata', () => {
    const order = curatedAssetOrder({ details: metadata.details })
    expect(order[assetOrderKey('EUR', 'rFirst')]).toBe(0)
    expect(curatedAssetOrder(null)).toEqual({})
  })
  it('normalizes hex case without changing three-character currency codes', () => {
    expect(assetOrderKey('ab'.repeat(20), 'rIssuer')).toBe(assetOrderKey('AB'.repeat(20), 'rIssuer'))
    expect(assetOrderKey('usd', 'rIssuer')).not.toBe(assetOrderKey('USD', 'rIssuer'))
  })
})

describe('partial token filtering', () => {
  const token = { name: 'Ripple Dollar', code: 'RLUSD', currency: '524C555344000000000000000000000000000000', issuerName: 'Ripple', issuer: 'rIssuer', pair: [] }
  it.each(['usd', 'DOLL', 'ripp', ' usd ripple ', 'rissuer', '524c55', ''])('matches names, codes and issuers without case sensitivity: %s', query => {
    expect(matchesAssetFilter(query, [token])).toBe(true)
  })
  it('matches AMM pair assets and normalized accents', () => {
    expect(matchesAssetFilter('euro gate', [{ name: 'XRP / EUR', pair: [{ name: 'Éuro', issuerName: 'GateHub' }] }])).toBe(true)
  })
  it('requires every search term to match the same issuance', () => {
    expect(matchesAssetFilter('Ripple GateHub', [token, { name: 'Dollar', issuerName: 'GateHub' }])).toBe(false)
    expect(matchesAssetFilter('Bitcoin', [token])).toBe(false)
  })
})
