import { XrplClient } from 'xrpl-client'

let ws = null

export default {
    install: (app, options) => {
        const connect = async (url, options) => {
            if (ws != null) return ws
            try {
                ws = new XrplClient(url, options)
                // ws = await connection.ready()
                return ws
            } catch(e) {
                throw(e)
            }
        }

        const getState = () => {
            return ws.getState()
        }

        const close = () => {
            ws?.close()
            ws = null
        }

        const send = async (command, options) => {
            const response = await ws.send(command, options)
            return response
        }

        const on = (event, fn) => {
            ws.on(event, fn)
        }

        const off = (event, fn) => { ws?.off(event, fn) }

        app.config.globalProperties.$rippled = {
            connect,
            getState,
            close,
            send,
            on,
            off
        }
    }
}
