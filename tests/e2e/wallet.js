export const ACCOUNT = 'rStargateKp4mWx0vQh7bTn2cRz9dLf6Ya'
export const DESTINATION = 'rAtlantisHq8sNeOwJk5gXv2tPc7mBd4Ry'
export const OTHER_ACCOUNT = 'rQLD6Lb7oNUNwejB7mJnJc2wooD2cKpFsw'
export const ISSUER = 'rIssuerOne111111111111111111111111'
export const SECOND_ISSUER = 'rIssuerTwo222222222222222222222222'
export const tokenHex = value => Buffer.from(value).toString('hex').padEnd(40, '0').toUpperCase()
export const RLUSD = tokenHex('RLUSD')
export const OPULENCE = tokenHex('Opulence')
export const LONG_TOKEN = tokenHex('TwentyCharacterToken')
export const LP_TOKEN = '03' + 'A1'.repeat(19)
export const POOL_ISSUER = 'rAMMPool111111111111111111111111111'

// Mock only external boundaries. The production app, wallet bridge and updated
// xrpl-client all run normally, including real WebSocket request/response handling.
export async function wallet(page, options = {}) {
  const requests = []
  const payments = []
  const authorizations = []
  const metadataRequests = []
  const lines = [
    { currency: RLUSD, account: ISSUER },
    { currency: 'FLR', account: ISSUER },
    { currency: OPULENCE, account: ISSUER },
    { currency: LONG_TOKEN, account: ISSUER },
    { currency: 'USD', account: ISSUER },
    { currency: 'USD', account: SECOND_ISSUER }
  ]
  if (options.fewLines) lines.splice(1)
  if (options.pools) lines.push({ currency: LP_TOKEN, account: POOL_ISSUER })
  await page.route('https://xaman.app/avatar/**', route => options.avatarFailure
    ? route.fulfill({ status: 404 })
    : route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#6f21f5" /><circle cx="16" cy="12" r="5" fill="white" /><path d="M6 28a10 10 0 0 1 20 0" fill="white" /></svg>' }))
  await page.route('https://assets.test/**', route => route.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="16" fill="#3052ff" /></svg>' }))
  await page.addInitScript(({ destination, cancelDestination }) => {
    window.nativeCommands = []
    window.ReactNativeWebView = {
      postMessage(message) {
        const command = JSON.parse(message)
        window.nativeCommands.push(command)
        // Deliver on the next task, as the native wallet does.
        setTimeout(() => {
          if (command.command === 'selectDestination') {
            window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(cancelDestination
              ? { reason: 'CLOSED' }
              : { reason: 'SELECTED', destination: { address: destination, name: 'Atlantis' } }) }))
          }
          if (command.command === 'openSignRequest') {
            window.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ reason: 'SIGNED' }) }))
          }
        }, 0)
      }
    }
  }, { destination: DESTINATION, cancelDestination: !!options.cancelDestination })

  let latestPayload
  await page.route('https://xaman.app/api/v1/**', async route => {
    const url = route.request().url()
    let data
    if (url.endsWith('/authorize')) {
      authorizations.push({ url, headers: route.request().headers() })
      if (authorizations.length <= (options.authFailures || 0)) {
        return route.fulfill({ status: 503, json: { error: 'Temporary authorization failure' } })
      }
      data = { jwt: 'test-jwt', ott: { account: ACCOUNT, version: '3.10.0', nodetype: options.xahau ? 'XAHAU' : 'MAINNET', nodewss: 'wss://ledger.test' } }
    } else if (new URL(url).pathname.endsWith('/curated-assets')) {
      metadataRequests.push(url)
      if (options.metadataFailure) return route.fulfill({ status: 503, json: {} })
      data = { details: {
        first: { name: 'First issuer', avatar: 'https://assets.test/first-issuer.svg', shortlist: true, currencies: {
          USD: { issuer: ISSUER, avatar: 'https://assets.test/usd.svg' },
          [RLUSD]: { issuer: ISSUER, name: 'RLUSD', avatar: options.noTokenArtwork ? '' : 'https://assets.test/rlusd.svg' },
          [OPULENCE]: { issuer: ISSUER, avatar: 'https://assets.test/opulence.svg' }
        } },
        second: { name: 'Second issuer', shortlist: true, currencies: { USD: { issuer: SECOND_ISSUER } } }
      } }
      data.issuers = options.curatedIssuerOrder || ['first', 'second']
      data.currencies = options.curatedCurrencyOrder || [RLUSD, 'USD']
      data.details.first.currencies[RLUSD].shortlist = 1
      data.details.first.currencies.USD.shortlist = 1
      data.details.second.currencies.USD.shortlist = 1
    } else if (route.request().method() === 'POST') {
      latestPayload = route.request().postDataJSON()
      payments.push(latestPayload)
      data = { uuid: 'test-payload' }
    } else {
      data = { response: latestPayload.txjson.TransactionType === 'SignIn' ? { account: OTHER_ACCOUNT } : { txid: 'TEST_TRANSACTION' } }
    }
    await route.fulfill({ json: data })
  })
  await page.routeWebSocket(/wss:\/\/ledger\.test/, ws => {
    ws.onMessage(raw => {
      const command = JSON.parse(String(raw))
      requests.push(command)
      let result = {}
      if (command.command === 'server_info') result = { info: { complete_ledgers: '1-100', validated_ledger: { base_fee_xrp: 0.00001 }, build_version: 'test' } }
      if (command.command === 'account_info') result = options.unactivated ? { error: 'actNotFound' } : { account_data: { Balance: '100000000' } }
      if (command.command === 'account_lines') result = { lines: options.manyLines || options.tokenCount ? Array.from({ length: options.tokenCount || 88 }, (_, i) => ({ currency: tokenHex('Token' + i), account: ISSUER })) : lines }
      if (command.command === 'amm_info') result = options.poolFailure ? { error: 'actNotFound' } : { amm: {
        amount: '100000000', amount2: { currency: RLUSD, issuer: ISSUER, value: '100' },
        lp_token: { currency: LP_TOKEN, issuer: options.poolMismatch ? SECOND_ISSUER : POOL_ISSUER, value: '100' }
      } }
      if (command.command === 'path_find' && command.subcommand === 'create') {
        result = { alternatives: options.noOffers ? [] : [
          { source_amount: '5312475', paths_computed: [[{ currency: 'XRP' }]] },
          { source_amount: { currency: OPULENCE, issuer: ISSUER, value: '12.5' }, paths_computed: [[{ type: 1, account: ISSUER, currency: OPULENCE }]] },
          { source_amount: { currency: OPULENCE, issuer: SECOND_ISSUER, value: '13' }, paths_computed: [[{ type: 1, account: SECOND_ISSUER, currency: OPULENCE }]] }
        ] }
        if (options.poolOffer) result.alternatives.push({ source_amount: { currency: LP_TOKEN, issuer: options.senderAsIssuer ? ACCOUNT : POOL_ISSUER, value: '1.5' }, paths_computed: [[{ type: 1, account: POOL_ISSUER, currency: LP_TOKEN, issuer: POOL_ISSUER }]] })
        if (options.senderAsIssuer) result.alternatives.push({ source_amount: { currency: RLUSD, issuer: ACCOUNT, value: '4' }, paths_computed: [[{ type: 1, account: ISSUER }]] })
      }
      if (options.pathError && command.command === 'path_find' && command.subcommand === 'create') {
        ws.send(JSON.stringify({ id: command.id, status: 'error', error: 'invalidParams', error_code: 31, error_message: 'Invalid parameters' }))
      } else {
        const response = JSON.stringify({ id: command.id, status: 'success', type: 'response', result })
        if (options.pathDelay && command.subcommand === 'create') setTimeout(() => ws.send(response), options.pathDelay)
        else ws.send(response)
      }
    })
  })
  return { requests, payments, authorizations, metadataRequests }
}
