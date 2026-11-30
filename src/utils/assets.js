import { currencyCodeFormat, isLiquidityPoolToken } from './currency.js'
import { curatedAssetOrder } from './currency-picker.js'

export const shortAddress = address => address ? `${address.slice(0, 5)}…${address.slice(-5)}` : ''

// Xaman PaymentOptionItem.renderIOU resolves the issuance from the first
// type-1 account step, since source_amount.issuer can be the paying account.
export function getOfferIssuer(option, destinationIssuer = null) {
  if (typeof option?.source_amount !== 'object') return null
  const paths = Array.isArray(option.paths_computed) ? option.paths_computed : []
  if (paths.length === 0 && destinationIssuer) return destinationIssuer
  const step = paths.flat().find(step => step?.type === 1 && step.account)
  if (step) return step.account
  return null
}

// Mirrors Xaman's BackendService.syncTokensDetails and AccountService.updateAMMPairs.
// Keep lookups off the payment path; failures retain readable local labels.
export function createAssetResolver({ getNetwork, getNativeCurrency, loadIssuer, loadCurated = async () => ({}), getAmmInfo, nativeIcons = {}, reactive = value => value }) {
  const assets = new Map()
  const pending = new Map()
  const issuers = new Map()
  const curatedByNetwork = new Map()
  const curatedPending = new Map()
  const queue = []
  let running = 0

  function schedule(task) {
    return new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject })
      drain()
    })
  }
  function drain() {
    while (running < 4 && queue.length) {
      const job = queue.shift()
      running++
      Promise.resolve().then(job.task).then(job.resolve, job.reject).finally(() => { running--; drain() })
    }
  }
  function issuerDetails(network, issuer) {
    const key = `${network}:${issuer}`
    if (!issuers.has(key)) {
      issuers.set(key, schedule(() => loadIssuer(issuer, network)).catch(() => ({ details: {} })))
    }
    return issuers.get(key)
  }
  function get(currency, issuer = null) {
    return assetForNetwork(currency, issuer, getNetwork(), getNativeCurrency())
  }
  function assetForNetwork(currency, issuer, network, nativeCurrency) {
    const key = `${network}:${issuer || ''}:${currency}`
    if (assets.has(key)) return assets.get(key)
    const isPool = isLiquidityPoolToken(currency)
    const asset = reactive({
      currency, issuer, code: currencyCodeFormat(currency), name: currencyCodeFormat(currency),
      issuerName: shortAddress(issuer), icon: !issuer && currency === nativeCurrency ? nativeIcons[nativeCurrency] || '' : '',
      issuerIcon: '', isPool, pair: []
    })
    assets.set(key, asset)
    if (issuer) {
      const task = (async () => {
        const [metadata, pool] = await Promise.all([
          issuerDetails(network, issuer),
          isPool ? schedule(() => getAmmInfo(issuer, network)).catch(() => null) : null
        ])
        let tokenName
        for (const details of Object.values(metadata?.details || {})) {
          const tokens = Object.values(details.currencies || {})
          if (!tokens.some(token => token.issuer === issuer)) continue
          const token = tokens.find(token => token.issuer === issuer && token.currency === currency)
            || Object.entries(details.currencies || {}).find(([code, token]) => code === currency && token.issuer === issuer)?.[1]
          asset.issuerName = details.name || asset.issuerName
          asset.issuerIcon = details.avatar || ''
          if (token) {
            tokenName = token.name
            asset.name = tokenName || asset.name
            asset.icon = token.avatar || ''
          }
          break
        }
        if (isPool) {
          const amm = (pool?.result || pool)?.amm
          // Never attach another pool's name or icons to this ledger token.
          if (amm?.lp_token?.currency?.toUpperCase() !== currency.toUpperCase() || amm.lp_token.issuer !== issuer) return
          const pair = [amm.amount, amm.amount2].map(amount => {
            if (typeof amount === 'string') return assetForNetwork(nativeCurrency, null, network, nativeCurrency)
            if (amount?.currency && amount?.issuer && !(amount.currency === currency && amount.issuer === issuer)) {
              return assetForNetwork(amount.currency, amount.issuer, network, nativeCurrency)
            }
            return null
          })
          if (pair.some(item => !item)) return
          asset.pair = pair
          asset.name = tokenName || pair.map(item => item.code).join(' / ')
        }
      })().catch(() => {})
      pending.set(key, task)
    }
    return asset
  }
  async function ready(currency, issuer = null) {
    const asset = get(currency, issuer)
    await pending.get(`${getNetwork()}:${issuer || ''}:${currency}`)
    return asset
  }
  function curated() {
    const network = getNetwork()
    if (!curatedByNetwork.has(network)) {
      const state = reactive({ order: {} })
      curatedByNetwork.set(network, state)
      curatedPending.set(network, schedule(() => loadCurated(network))
        .then(data => { state.order = curatedAssetOrder(data) }).catch(() => {}))
    }
    return curatedByNetwork.get(network)
  }
  async function readyCurated() {
    const state = curated()
    await curatedPending.get(getNetwork())
    return state
  }
  return { get, ready, curated, readyCurated }
}
