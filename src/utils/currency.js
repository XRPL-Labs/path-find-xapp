// XRPL nonstandard currency codes are 20 bytes, padded with NUL bytes.
// Decode them before layout so invisible padding cannot shift centered text.
export const isLiquidityPoolToken = code => typeof code === 'string' && /^03[a-f\d]{38}$/i.test(code)

export function currencyCodeFormat(code, maxLength = Infinity) {
  if (typeof code !== 'string') return ''
  let name = code
  if (isLiquidityPoolToken(code)) {
    // LP codes contain a hash, not UTF-8. Match Xaman's readable fallback
    // until amm_info resolves the underlying assets.
    name = `LP ${code.slice(2, 6)}...${code.slice(-3)}`
  } else if (/^[a-f\d]{40}$/i.test(code)) {
    const bytes = Uint8Array.from(code.match(/../g), byte => parseInt(byte, 16))
    const payload = bytes[0] === 0x02 ? bytes.subarray(8) : bytes
    try {
      name = new TextDecoder('utf-8', { fatal: true }).decode(payload).replace(/\0/g, '').replace(/[\r\n]+/g, ' ').trim()
      if (/[\u0001-\u001f\u007f-\u009f]/.test(name)) name = `${code.slice(0, 4)}...${code.slice(-4)}`
    } catch {
      name = `${code.slice(0, 4)}...${code.slice(-4)}`
    }
  }
  return Array.from(name).slice(0, maxLength).join('')
}
