import { createApp } from 'vue'
import App from './App.vue'
import './styles.css'

import { library } from '@fortawesome/fontawesome-svg-core'
import { faArrowLeft, faExclamationCircle, faRetweet } from '@fortawesome/free-solid-svg-icons'
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome'

library.add(faArrowLeft, faExclamationCircle, faRetweet)

const app = createApp(App)

import { createI18n } from 'vue-i18n'

import { languages, defaultLocale } from './locale/index.js'
const messages = Object.assign(languages)

const i18n = createI18n({
    legacy: false,
    globalInjection: true,
    locale: defaultLocale,
    fallbackLocale: 'en',
    messages
})

import mitt from 'mitt'
const emitter = mitt()
app.config.globalProperties.$emitter = emitter

app.use(i18n)
app.component('fa', FontAwesomeIcon)

import rippled from './plugins/rippled-vue'
import xapp from './plugins/xapp-vue'
import assets from './plugins/assets-vue'
app.use(rippled)
app.use(xapp, {
    // Vue CLI's original app ignored VUE_APP_API_ENDPOINT. Keep ignoring old
    // deployment values so the migration cannot reactivate an obsolete proxy.
    api: import.meta.env.VITE_API_ENDPOINT || 'https://xaman.app/api/v1/xapp-jwt',
    key: import.meta.env.VITE_XAPP_KEY || import.meta.env.VUE_APP_XAPP_KEY,
})
app.use(assets)

app.mount('#app')
