import { describe, expect, it } from 'vitest'
import { currencyCodeFormat } from '../src/utils/currency.js'

const hex = value => Buffer.from(value).toString('hex').padEnd(40, '0')

describe('currency names', () => {
  it.each(['XRP', 'XAH', 'USD', 'RLUSD', 'FLR', 'Opulence', 'LongCurrencyName'])('preserves the complete name %s', name => {
    expect(currencyCodeFormat(name)).toBe(name)
  })
  it.each(['RLUSD', 'FLR', 'Opulence', 'écoin', '🪙Token'])('decodes padded UTF-8 %s without invisible alignment characters', name => {
    const decoded = currencyCodeFormat(hex(name))
    expect(decoded).toBe(name)
    expect(decoded).not.toContain('\0')
  })
  it('decodes XLS-15d names after the eight-byte header without Node Buffer in the browser', () => {
    const code = '0200000000000000' + Buffer.from('Token').toString('hex').padEnd(24, '0')
    expect(currencyCodeFormat(code)).toBe('Token')
  })
  it('only decodes complete 160-bit hex codes', () => {
    expect(currencyCodeFormat('DEADBEEF')).toBe('DEADBEEF')
    expect(currencyCodeFormat('000000000000000000000000000000000000000Z')).toMatch(/Z$/)
  })
  it('supports explicit shortening without splitting Unicode characters', () => {
    expect(currencyCodeFormat(hex('🪙Token'), 2)).toBe('🪙T')
  })
  it('handles absent codes', () => {
    expect(currencyCodeFormat(null)).toBe('')
    expect(currencyCodeFormat(undefined)).toBe('')
  })
  it('does not decode binary AMM pool identifiers as UTF-8', () => {
    const name = currencyCodeFormat('03' + 'FF'.repeat(19))
    expect(name).toBe('LP FFFF...FFF')
    expect(name).not.toContain('�')
  })
  it('uses a readable hex fallback for invalid UTF-8 and removes embedded line breaks', () => {
    expect(currencyCodeFormat('FF'.repeat(20))).toBe('FFFF...FFFF')
    expect(currencyCodeFormat(hex('A\nB'))).toBe('A B')
  })
})
