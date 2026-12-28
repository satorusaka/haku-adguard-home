import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

// `haku verify` checks that the release matches the source and that Haku accepts it. These are the promises to the Owner.
const { widgets, complications, connection, runtime } = JSON.parse(await readFile(new URL('../haku-extension.json', import.meta.url), 'utf8'))

test('the release has four widgets, and asks for an address, a user name and a password', () => {
  assert.deepEqual(widgets.map(({ path }: { path: string }) => path).sort(), ['blocked', 'protection', 'recent', 'top'].map(name => `release/satorusaka.adguard-home.${name}.widget.json`))
  assert.deepEqual(connection.settings.map(({ key, secret = false }: { key: string; secret?: boolean }) => [key, secret]), [['address', false], ['user', false], ['password', true]])
})

test('the module reaches only AdGuard Home, which alone gets the password', () => {
  assert.deepEqual(runtime.network ?? [], [])
  assert.deepEqual(runtime.local.map(({ setting }: { setting: string }) => setting), ['address'])
  assert.deepEqual(runtime.sendTo, { password: ['local:address'] })
})

test('only Protection has buttons', async () => {
  for (const { path } of widgets) assert.equal((await readFile(new URL(`../${path}`, import.meta.url), 'utf8')).includes('"action"'), path.includes('.protection.'), path)
})

test('the release has one reading for full pages', () => {
  assert.deepEqual(complications.map(({ path }: { path: string }) => path).sort(), ['protection'].map(name => `release/satorusaka.adguard-home.${name}-reading.complication.json`))
})
