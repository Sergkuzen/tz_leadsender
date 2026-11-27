import { normalizeMessageContent } from '@whiskeysockets/baileys'

export async function sendText(socket, line) {
  const match = /^\+?([1-9]\d{1,14})\s+(.+)$/u.exec(line.trim())
  if (!match) {
    throw new Error('Введите номер с кодом страны и текст, например: +12025550123 Привет!')
  }

  const [, number, text] = match
  const contacts = await socket.onWhatsApp(number)
  if (!contacts) throw new Error('WhatsApp не ответил на запрос о номере')

  const [contact] = contacts
  if (!contact?.exists) {
    throw new Error(`Номер +${number} не зарегистрирован в WhatsApp`)
  }
  await socket.sendMessage(contact.jid, { text })
}

export function printIncoming({ type, messages }) {
  if (type !== 'notify') return

  for (const { key, message } of messages) {
    if (key.fromMe || !message || key.remoteJid === 'status@broadcast') continue

    const content = normalizeMessageContent(message)
    const text = content?.conversation ?? content?.extendedTextMessage?.text
    if (text) console.log('[%s] %s', key.remoteJid, JSON.stringify(text))
  }
}
