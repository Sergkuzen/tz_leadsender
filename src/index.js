import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import makeWASocket, { DisconnectReason, useMultiFileAuthState } from '@whiskeysockets/baileys'
import { HttpsProxyAgent } from 'https-proxy-agent'
import pino from 'pino'
import qrcode from 'qrcode-terminal'
import { printIncoming, sendText } from './messages.js'

const sessionDir = fileURLToPath(new URL('../session/', import.meta.url))
const { state, saveCreds } = await useMultiFileAuthState(sessionDir)
const input = createInterface({ input: process.stdin, output: process.stdout })
const logger = pino({ level: 'silent' })
const agent = process.env.WHATSAPP_PROXY ? new HttpsProxyAgent(process.env.WHATSAPP_PROXY) : undefined
let socket
let connected = false
let retryTimer

function connect() {
  socket = makeWASocket({ auth: state, agent, logger, markOnlineOnConnect: false, syncFullHistory: false })
  socket.ev.on('messages.upsert', printIncoming)
  socket.ev.on('creds.update', () => saveCreds().catch(error => {
    console.error('Не удалось сохранить сессию:', error.message)
    process.exitCode = 1
    input.close()
  }))
  socket.ev.on('connection.update', ({ connection, qr, lastDisconnect }) => {
    if (qr) {
      console.log('Откройте «Связанные устройства» в WhatsApp и отсканируйте QR-код')
      qrcode.generate(qr, { small: true })
    }
    if (connection === 'open') {
      connected = true
      console.log('Подключено. Введите номер и сообщение, например: +12025550123 Привет!')
    }
    if (connection !== 'close') return
    connected = false
    if (input.closed) return

    const error = lastDisconnect?.error
    const reason = error?.output?.statusCode
    if ([DisconnectReason.loggedOut, DisconnectReason.badSession, DisconnectReason.multideviceMismatch].includes(reason)) {
      console.error('Сессия недействительна. Переместите папку session за пределы проекта и запустите приложение для входа по QR')
    } else if ([DisconnectReason.connectionReplaced, DisconnectReason.forbidden].includes(reason)) {
      console.error('WhatsApp закрыл сессию:', error.message)
    } else {
      const delay = reason === DisconnectReason.restartRequired ? 0 : 5000
      if (delay) console.error('Потеряно соединение. Повтор через 5 секунд', error?.message ?? '')
      retryTimer = setTimeout(connect, delay)
      return
    }
    process.exitCode = 1
    input.close()
  })
}

input.on('line', async line => {
  if (!line.trim()) return
  if (!connected) {
    console.log('Дождитесь подключения к WhatsApp.')
    return
  }
  try {
    await sendText(socket, line)
    console.log('Отправлено.')
  } catch (error) {
    console.error(error.message)
  }
})

input.on('close', () => {
  clearTimeout(retryTimer)
  socket?.end()
})
input.on('SIGINT', () => input.close())
process.on('SIGTERM', () => input.close())

console.log('Подключение к WhatsApp…')
connect()
