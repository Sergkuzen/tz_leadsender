import assert from 'node:assert/strict'
import { test } from 'node:test'
import { printIncoming, sendText } from '../src/messages.js'

test('отправляет текст на JID, который вернул WhatsApp', async () => {
  let sent = false
  const socket = {
    async onWhatsApp(number) {
      assert.equal(number, '12025550123')
      return [{ exists: true, jid: 'recipient@s.whatsapp.net' }]
    },
    sendMessage(jid, message) {
      assert.equal(jid, 'recipient@s.whatsapp.net')
      assert.deepEqual(message, { text: 'Встреча в 15:00' })
      sent = true
    }
  }
  await sendText(socket, '+12025550123 Встреча в 15:00')
  assert.ok(sent)
})

test('сообщает об отсутствии аккаунта и пропускает отправку', async () => {
  for (const contacts of [[], [{ exists: false }]]) {
    const socket = { onWhatsApp: async () => contacts }
    await assert.rejects(sendText(socket, '12025550123 Привет'), /не зарегистрирован/)
  }
})

test('отличает сбой проверки от отсутствия аккаунта', async () => {
  const socket = { onWhatsApp: async () => undefined }
  await assert.rejects(sendText(socket, '12025550123 Привет'), /не ответил/)
})

test('отклоняет ошибочный номер и пустой текст до обращения к WhatsApp', async () => {
  for (const line of ['+12025550123   ', 'abc Привет', '+0123 Привет']) {
    await assert.rejects(sendText({}, line), /Введите номер/)
  }
})

test('выводит оба входящих текста из одного события и пропускает собственные сообщения', t => {
  const log = t.mock.method(console, 'log', () => {})
  const key = { remoteJid: '12025550123@s.whatsapp.net' }
  printIncoming({ type: 'notify', messages: [
    { key, message: { conversation: 'Первое' } },
    { key: { ...key, fromMe: true }, message: { conversation: 'Исходящее' } },
    { key, message: { extendedTextMessage: { text: 'Второе' } } }
  ] })
  assert.deepEqual(log.mock.calls.map(call => call.arguments[2]), ['"Первое"', '"Второе"'])
})
