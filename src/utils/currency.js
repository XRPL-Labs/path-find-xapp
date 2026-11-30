// XRPL nonstandard currency codes are 20 bytes, padded with NUL bytes.
// Decode them before layout so invisible padding cannot shift centered text.
export function currencyCodeFormat(code, maxLength = Infinity) {
  if (typeof code !== 'string') return ''
  let name = code
  if (/^[a-f\d]{40}$/i.test(code)) {
    const bytes = Uint8Array.from(code.match(/../g), byte => parseInt(byte, 16))
    const payload = bytes[0] === 0x02 ? bytes.subarray(8) : bytes
    name = new TextDecoder().decode(payload).replace(/\0/g, '').trim()
  }
  return Array.from(name).slice(0, maxLength).join('')
}
