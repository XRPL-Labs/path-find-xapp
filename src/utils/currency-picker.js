const normalize = value => String(value || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
const shortlisted = value => value === 1 || value === true

export const assetOrderKey = (currency, issuer) => JSON.stringify([
  /^[a-f\d]{40}$/i.test(currency) ? currency.toUpperCase() : currency,
  issuer
])

// Respect the backend's currency and issuer order, and only promote the exact
// shortlisted issuance. A different issuer using the same code gets no boost.
export function curatedAssetOrder(data) {
  const order = {}
  const details = data?.details || {}
  const issuers = [...new Set([...(data?.issuers || []), ...Object.keys(details)])]
  const currencies = [...new Set([...(data?.currencies || []), ...issuers.flatMap(name => Object.keys(details[name]?.currencies || {}))])]
  let index = 0
  for (const code of currencies) {
    for (const name of issuers) {
      const issuer = details[name]
      const token = issuer?.currencies?.[code]
      if (!shortlisted(issuer?.shortlist) || !shortlisted(token?.shortlist) || !token.issuer) continue
      const key = assetOrderKey(token.currency || code, token.issuer)
      if (!(key in order)) order[key] = index++
    }
  }
  return order
}

export function matchesAssetFilter(query, assets) {
  const terms = normalize(query).trim().split(/\s+/).filter(Boolean)
  if (!terms.length) return true
  return assets.some(asset => {
    const fields = item => [item.name, item.code, item.currency, item.issuerName, item.issuer]
    const text = normalize([...fields(asset), ...(asset.pair || []).flatMap(fields)].join(' '))
    return terms.every(term => text.includes(term))
  })
}
