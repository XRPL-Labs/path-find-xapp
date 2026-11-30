import { reactive } from 'vue'
import { createAssetResolver } from '@/utils/assets.js'
// Native avatars match Xaman-App's src/common/constants/network.ts (797ddd4).
import xrp from '@/assets/xrp.png'
import xah from '@/assets/xah.png'

export default {
  install(app) {
    const { $xapp, $rippled } = app.config.globalProperties
    app.config.globalProperties.$assets = createAssetResolver({
      reactive,
      getNetwork: $xapp.getNetwork,
      getNativeCurrency: $xapp.getCurrency,
      nativeIcons: { XRP: xrp, XAH: xah },
      loadIssuer: async (issuer, network) => {
        const url = new URL('https://xaman.app/api/v1/platform/curated-assets')
        url.search = new URLSearchParams({ issuer, network: network === 'XAHAU' ? 'XAHAU' : 'MAINNET' })
        const controller = new AbortController()
        const timeout = setTimeout(() => controller.abort(), 10000)
        try {
          const response = await fetch(url, { signal: controller.signal })
          if (!response.ok) throw new Error('Asset metadata unavailable')
          return await response.json()
        } finally { clearTimeout(timeout) }
      },
      getAmmInfo: issuer => $rippled.send({ command: 'amm_info', amm_account: issuer }, { timeoutSeconds: 10 })
    })
  }
}
