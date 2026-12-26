// Runs the module in Haku's own sandbox against a made-up AdGuard Home.
import assert from 'node:assert/strict'
import test from 'node:test'
import { ModuleError, startModule } from 'haku-sdk/testing'
import type { ModuleRequest } from 'haku-sdk/testing'

const now = '2026-12-24T04:00:00.000Z', minute = 60_000
const hours = (last: number, count = 24) => Array.from({ length: count }, (_, index) => index === count - 1 ? last : 10)
const stats = {
  time_units: 'hours', dns_queries: hours(170), blocked_filtering: hours(60).map(count => count === 10 ? 2 : count), replaced_safebrowsing: hours(4).map(count => count === 10 ? 0 : count), replaced_parental: Array(24).fill(0),
  avg_processing_time: 0.0142, top_queried_domains: [{ 'github.com': 40 }], top_blocked_domains: [{ 'doubleclick.net': 30 }, { 'ads.example': 15 }], top_clients: [{ '192.168.1.9': 200 }, { '192.168.1.12': 90 }, { '192.168.1.50': 10 }],
}
const query = (name: string, client: string, seconds: number, change: object = {}) => ({ question: { name }, client, client_info: { name: '' }, reason: 'FilteredBlackList', time: new Date(Date.parse(now) - seconds * 1000).toISOString(), ...change })
const log = [query('ads.example', '192.168.1.9', 5), query('ads.example', '192.168.1.9', 6), query('youtube.com', '192.168.1.12', 60, { reason: 'FilteredBlockedService' }), query('github.com', '192.168.1.12', 61, { reason: 'NotFilteredNotFound' }), query('ads.example', '192.168.1.50', 90, { client_info: { name: 'Laptop' } })]

type Home = { password?: string | null; stranger?: number; answer?: (request: ModuleRequest) => Response | undefined; left?: number; on?: boolean }
/** Signed in means a login went through: Haku keeps the cookie, out of the module's sight. */
const start = async (home: Home = {}, address = '192.168.1.2:3000') => {
  const { password = 'right', stranger = 401 } = home
  const state = { signedIn: password === null, on: home.on ?? true, left: home.left ?? 0 }
  const module = await startModule({
    settings: { address, user: 'admin', password: 'right' }, now, household: { latitude: 1.29, longitude: 103.83, timeZone: 'Asia/Singapore' },
    respond: request => {
      const answer = home.answer?.(request)
      if (answer) return answer
      const path = request.url.pathname.replace('/control', ''), body = request.method === 'POST' ? JSON.parse(String(request.body)) : null
      if (path === '/login') { state.signedIn = body.password === password; return new Response('', { status: state.signedIn ? 200 : 403 }) }
      if (!state.signedIn) return new Response('', { status: stranger })
      if (path === '/protection') { state.on = body.enabled; state.left = body.duration ?? 0; return new Response('OK') }
      if (path === '/status') return Response.json({ protection_enabled: state.on, protection_disabled_duration: state.left, running: true })
      if (path === '/stats/config' || path === '/querylog/config') return Response.json({ enabled: true })
      if (path === '/stats') return Response.json(stats)
      if (path === '/querylog') return Response.json({ data: log })
      if (path === '/clients') return Response.json({ clients: [{ name: 'Living room TV', ids: ['192.168.1.9'] }], auto_clients: [{ name: 'tv.lan', ip: '192.168.1.9' }, { name: 'phone.lan', ip: '192.168.1.12' }, { name: '', ip: '192.168.1.50' }] })
      return new Response('404 page not found', { status: 404 })
    },
  })
  return Object.assign(module, { state })
}
type Module = Awaited<ReturnType<typeof start>>
const report = async (module: Module, capability: string, key = 'server') => (await module.refresh([key])).find(found => found.key === key && found.capability.includes(capability))!.value as any
const rejects = (work: Promise<unknown>, pattern: RegExp) => assert.rejects(work, error => error instanceof ModuleError && pattern.test(error.message))
const logins = (module: Module) => module.requests.filter(({ url }) => url.pathname === '/control/login').length
const tap = (module: Module, action: string, args = {}) => module.invoke({ key: 'server', capability: 'satorusaka.adguard-home.protection.v1', action, args })

test('signs in once, when asked to, and sends the password nowhere else', async () => {
  for (const stranger of [401, 403]) {
    await using module = await start({ stranger })
    await module.catalog()
    await module.refresh(['server', 'top/devices', 'sensor/percent'])
    assert.equal(logins(module), 1)
    assert.ok(module.requests.every(({ url, body }) => url.origin === 'http://192.168.1.2:3000' && (url.pathname === '/control/login' || !String(body ?? '').includes('right'))))
  }
})

test('an AdGuard Home without a password is never sent one', async () => {
  await using module = await start({ password: null })
  await module.catalog()
  assert.equal(logins(module), 0)
})

test('never tries a refused password again, because five lock Haku out', async () => {
  await using module = await start({ password: 'other' })
  for (let attempt = 0; attempt < 8; attempt++) { await rejects(module.catalog(), /doesn’t know this user name and password/); module.advance(minute) }
  assert.equal(logins(module), 1)
})

test('says how long a lockout lasts', async () => {
  await using module = await start({ answer: ({ url }) => url.pathname === '/control/login' ? new Response('', { status: 429, headers: { 'retry-after': '890' } }) : undefined })
  await rejects(module.catalog(), /Try again in 15 min/)
})

test('signs in again when the session is gone', async () => {
  await using module = await start()
  await module.catalog()
  module.state.signedIn = false
  module.advance(minute)
  assert.equal((await report(module, 'protection')).state, 'on')
  assert.equal(logins(module), 2)
})

test('reports the numbers of the last day, with malware counted as blocked', async () => {
  await using module = await start()
  await module.catalog()
  const { bars, ...rest } = await report(module, 'blocked')
  assert.deepEqual(rest, { note: '', period: '24 hours', start: '24 hours ago', percent: 27.5, blocked: 110, requests: 400, reply: 14 })
  assert.deepEqual([bars.length, bars[0], bars[23]], [24, { all: 5.9, blocked: 1.2 }, { all: 100, blocked: 37.6 }])
  assert.equal(module.requests.find(({ url }) => url.pathname === '/control/stats')!.url.searchParams.get('recent'), '86400000')
  assert.deepEqual((await module.refresh(['sensor/percent']))[0]!.value, { value: 27.5, unit: '%', digits: 1 })
})

test('takes what it can get: short statistics, days, and versions that answer with every hour', async () => {
  const kinds: [object, string, number, number][] = [
    [{ dns_queries: [0, 8], blocked_filtering: [0, 2], replaced_safebrowsing: [0, 0], replaced_parental: [0, 0] }, '2 hours', 2, 8],
    [{ dns_queries: hours(10, 168), blocked_filtering: hours(10, 168), replaced_safebrowsing: hours(0, 168), replaced_parental: Array(168).fill(0) }, '24 hours', 24, 240],
    [{ time_units: 'days', dns_queries: Array(30).fill(5), blocked_filtering: Array(30).fill(1), replaced_safebrowsing: [], replaced_parental: [] }, '24 days', 24, 120],
  ]
  for (const [change, period, bars, requests] of kinds) {
    await using module = await start({ answer: ({ url }) => url.pathname !== '/control/stats' ? undefined : url.searchParams.has('recent') && period === '2 hours' ? new Response('out of range', { status: 400 }) : Response.json({ ...stats, ...change }) })
    await module.catalog()
    const found = await report(module, 'blocked')
    assert.deepEqual([found.period, found.bars.length, found.requests], [period, bars, requests])
  }
})

test('names devices as the Owner did, then as AdGuard Home found them', async () => {
  await using module = await start()
  await module.catalog()
  assert.deepEqual((await report(module, 'top', 'top/devices')).items, [{ name: 'Living room TV', count: 200, share: 100 }, { name: 'phone.lan', count: 90, share: 45 }, { name: '192.168.1.50', count: 10, share: 5 }])
  assert.deepEqual((await report(module, 'top', 'top/blocked')).items[1], { name: 'ads.example', count: 15, share: 50 })
})

test('lists what was just blocked, once per site and device', async () => {
  await using module = await start()
  await module.catalog()
  assert.deepEqual((await report(module, 'recent')).items.map(({ name, device }: any) => [name, device]), [['ads.example', 'Living room TV'], ['youtube.com', 'phone.lan'], ['ads.example', 'Laptop']])
})

test('asks again the way a version wants it', async () => {
  await using module = await start({ answer: ({ url }) => url.pathname === '/control/querylog' && url.searchParams.has('response_status') ? new Response('', { status: 400 }) : undefined })
  await module.catalog()
  assert.equal((await report(module, 'recent')).items.length, 3)
})

test('says when statistics or the query log are off, or broken, and goes on', async () => {
  await using module = await start({ answer: ({ url }) => url.pathname.endsWith('/config') ? Response.json({ enabled: false }) : undefined })
  await module.catalog()
  assert.match((await report(module, 'blocked')).note, /Statistics are off/)
  assert.match((await report(module, 'top', 'top/blocked')).note, /Statistics are off/)
  assert.match((await report(module, 'recent')).note, /query log is off/)
  assert.deepEqual([(await report(module, 'protection')).percent, (await module.refresh(['sensor/percent']))[0]!.value], [null, null])
  await using broken = await start({ answer: ({ url }) => /stats|querylog/.test(url.pathname) ? new Response('', { status: 500 }) : undefined })
  await broken.catalog()
  assert.deepEqual([(await report(broken, 'protection')).state, await report(broken, 'blocked'), await report(broken, 'recent')], ['on', null, null])
})

test('pauses, adds time to a pause, and turns protection back on', async () => {
  await using module = await start()
  await module.catalog()
  assert.equal(await tap(module, 'pause', { minutes: 5 }), 'accepted')
  assert.deepEqual([module.state.on, module.state.left], [false, 5 * minute])
  const paused = await report(module, 'protection')
  assert.deepEqual([paused.state, paused.span, Date.parse(paused.until) - Date.parse(paused.readAt)], ['paused', 300, 5 * minute])
  module.state.left = 2 * minute
  assert.equal(await tap(module, 'extend', { minutes: 30 }), 'accepted')
  assert.equal(module.state.left, 32 * minute)
  assert.equal(await tap(module, 'resume'), 'accepted')
  assert.deepEqual([module.state.on, (await report(module, 'protection')).until], [true, null])
})

test('keeps how long a pause was, while the time left runs down', async () => {
  await using module = await start({ on: false, left: 5 * minute })
  await module.catalog()
  const { until } = await report(module, 'protection')
  module.state.left -= 2 * minute + 800
  module.advance(2 * minute)
  const later = await report(module, 'protection')
  assert.deepEqual([later.until, later.span, later.gone], [until, 300, 120])
})

test('tells off for good from paused', async () => {
  await using module = await start({ on: false })
  await module.catalog()
  const { state, until } = await report(module, 'protection')
  assert.deepEqual([state, until], ['off', null])
})

test('declines what makes no sense', async () => {
  await using module = await start()
  await module.catalog()
  assert.deepEqual([await tap(module, 'extend', { minutes: 30 }), await tap(module, 'pause', { minutes: 0 }), await tap(module, 'pause', { minutes: 99_999 })], ['declined', 'declined', 'declined'])
  assert.equal(module.state.on, true)
})

test('says what is wrong with an address', async () => {
  const cases: [() => Response, RegExp][] = [
    [() => new Response('<html>'), /no AdGuard Home at this address/], [() => new Response('', { status: 404 }), /no AdGuard Home at this address/], [() => Response.json({}), /no AdGuard Home at this address/],
    [() => new Response('', { status: 302, headers: { location: '/install.html' } }), /Finish setting up/], [() => new Response('', { status: 301, headers: { location: 'https://dns.example/control/status' } }), /Use https:\/\/dns\.example instead/],
  ]
  for (const [answer, message] of cases) { await using module = await start({ answer }); await rejects(module.catalog(), message) }
})

test('the Test button names AdGuard Home, and sends nothing of the Owner’s', async () => {
  for (const answer of [new Response('{"message":"no host in query parameters and no server_name"}', { status: 500 }), new Response('<plist><key>PayloadType</key><string>com.apple.dnsSettings.managed</string></plist>')]) {
    await using module = await start({ answer: ({ url }) => url.pathname === '/apple/doh.mobileconfig' ? answer : undefined })
    assert.equal(await module.identify('address'), 'AdGuard Home')
    assert.deepEqual(module.requests.map(({ method }) => method), ['GET'])
  }
  await using other = await start({ answer: () => new Response('<html>') })
  await rejects(other.identify('address'), /no .+ at this address/)
})
