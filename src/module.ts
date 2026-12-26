import { defineRuntimeModule } from 'haku-sdk/runtime'
import type { RuntimeContext, RuntimeReport, RuntimeResource } from 'haku-sdk/runtime'
import { blocked as blockedCapability, most, protection as protectionCapability, recent as recentCapability, top as topCapability } from './capabilities.ts'

type Settings = { address: string; user: string }
type Context = RuntimeContext<Settings>
type Status = { protection_enabled: boolean; protection_disabled_duration: number; running: boolean }
/** AdGuard Home's top lists are objects of one key each. */
type Top = Record<string, number>[]
type Stats = {
  time_units: 'hours' | 'days'; dns_queries: number[]; blocked_filtering: number[]; replaced_safebrowsing: number[]; replaced_parental: number[]
  avg_processing_time: number; top_queried_domains: Top; top_blocked_domains: Top; top_clients: Top
}
type Query = { question: { name: string }; client: string; client_id?: string; client_info?: { name?: string }; reason: string; time: string }
type Clients = { clients: { name: string; ids: string[] }[] | null; auto_clients: { name: string; ip: string }[] | null }

const second = 1_000, minute = 60 * second, day = 24 * 60 * minute
/** How long an answer is good for. Haku asks every 15 seconds, but the numbers and names change slowly. */
const fresh = { status: 5 * second, log: 8 * second, stats: 30 * second, clients: 5 * minute }

const server = 'server'
const lists = [
  { key: 'top/blocked', label: 'Most blocked sites', title: 'Most blocked', icon: 'block', from: 'top_blocked_domains' },
  { key: 'top/devices', label: 'Busiest devices', title: 'Busiest devices', icon: 'devices', from: 'top_clients' },
  { key: 'top/visited', label: 'Most visited sites', title: 'Most visited', icon: 'public', from: 'top_queried_domains' },
] as const
const sensors = [
  { key: 'sensor/percent', label: 'Blocked share', icon: 'shield' }, { key: 'sensor/blocked', label: 'Blocked requests', icon: 'block' },
  { key: 'sensor/requests', label: 'Requests', icon: 'dns' }, { key: 'sensor/reply', label: 'Reply time', icon: 'speed' },
]

const base = (ctx: Context) => (ctx.settings.address.includes('://') ? ctx.settings.address : `http://${ctx.settings.address}`).replace(/\/+$/, '')
const send = (ctx: Context, path: string, body?: string) => ctx.fetch(`${base(ctx)}/control${path}`, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body })

let signingIn: Promise<void> | undefined
/** AdGuard Home refused this password. Five wrong ones lock Haku's address out, so it is never sent a second time. */
let refused: string | undefined

/** Haku keeps the session cookie this brings. */
async function signIn(ctx: Context) {
  if (refused) throw ctx.keyRejected(refused)
  const response = await send(ctx, '/login', JSON.stringify({ name: ctx.settings.user, password: ctx.secret('password') }))
  if (response.status === 429) {
    const wait = Math.ceil(Number(response.headers['retry-after'] ?? 900) / 60)
    throw new Error(`AdGuard Home refuses sign-ins after too many wrong passwords. Try again in ${wait} min.`)
  }
  if (response.status === 400 || strange(response.status)) throw ctx.keyRejected(refused = 'AdGuard Home doesn’t know this user name and password.')
  if (!response.ok) throw new Error(response.status === 404 ? 'There’s no AdGuard Home at this address.' : `AdGuard Home answered ${response.status}.`)
}

/** What AdGuard Home says to a stranger. Old versions, such as 0.107.57, say 403. */
const strange = (status: number) => status === 401 || status === 403
/** Signs in only when asked to: an AdGuard Home without a password never asks, and a session outlives a restart. */
async function call(ctx: Context, path: string, body?: string) {
  let response = await send(ctx, path, body)
  if (strange(response.status)) {
    await (signingIn ??= signIn(ctx).finally(() => { signingIn = undefined }))
    response = await send(ctx, path, body)
    if (strange(response.status)) throw new Error('AdGuard Home didn’t keep the sign-in.')
  }
  const location = response.headers.location
  if (response.status >= 300 && response.status < 400 && location) {
    if (/install\.html/.test(location)) throw new Error('Finish setting up AdGuard Home first.')
    const { origin } = new URL(location, base(ctx))
    throw new Error(origin === new URL(base(ctx)).origin ? 'There’s no AdGuard Home at this address.' : `This address forwards to another. Use ${origin} instead.`)
  }
  if (response.status === 404) throw new Error('There’s no AdGuard Home at this address.')
  return response
}
async function get<T>(ctx: Context, path: string): Promise<T> {
  const response = await call(ctx, path)
  if (!response.ok) throw new Error(`AdGuard Home answered ${response.status}.`)
  return response.json<T>().catch(() => { throw new Error('There’s no AdGuard Home at this address.') })
}

/** Haku asks for up to 20 resources a call, so what several need is read once. */
const kept = new Map<string, { at: number; answer: Promise<unknown> }>()
function keep<T>(ctx: Context, what: keyof typeof fresh, read: () => Promise<T>): Promise<T> {
  const known = kept.get(what)
  if (known && ctx.now() - known.at < fresh[what]) return known.answer as Promise<T>
  const answer = read()
  kept.set(what, { at: ctx.now(), answer })
  answer.catch(() => { if (kept.get(what)?.answer === answer) kept.delete(what) })
  return answer
}

const status = (ctx: Context) => keep(ctx, 'status', async () => {
  const found = await get<Status>(ctx, '/status')
  if (typeof found.protection_enabled !== 'boolean') throw new Error('There’s no AdGuard Home at this address.')
  return { ...found, at: ctx.now() }
})
/** Null while the Owner has statistics off. */
const statistics = (ctx: Context) => keep(ctx, 'stats', async () => {
  const { enabled } = await get<{ enabled: boolean }>(ctx, '/stats/config')
  if (!enabled) return null
  // Refused when less than a day is kept, and not known before 0.107.72.
  const response = await call(ctx, `/stats?recent=${day}`)
  return response.ok ? response.json<Stats>() : get<Stats>(ctx, '/stats')
})
const blockedReasons = ['FilteredBlackList', 'FilteredBlockedService', 'FilteredSafeBrowsing', 'FilteredParental']
let both = true
/** Null while the Owner has the query log off. */
const log = (ctx: Context) => keep(ctx, 'log', async () => {
  const { enabled } = await get<{ enabled: boolean }>(ctx, '/querylog/config')
  if (!enabled) return null
  const query = `/querylog?limit=100&${blockedReasons.map(reason => `reason=${reason}`).join('&')}`
  // Versions before 0.107.77 only know `response_status`, those up to 0.107.80 refuse both together, and 1.0 ignores it.
  let response = await call(ctx, both ? `${query}&response_status=blocked` : query)
  if (both && response.status === 400) response = await call(ctx, (both = false, query))
  if (!response.ok) throw new Error(`AdGuard Home answered ${response.status} for its query log.`)
  const { data } = await response.json<{ data: Query[] | null }>()
  return (data ?? []).filter(({ reason }) => blockedReasons.includes(reason))
})
/** Devices by address. The names the Owner gave come first. */
const devices = (ctx: Context) => keep(ctx, 'clients', async () => {
  const { clients, auto_clients } = await get<Clients>(ctx, '/clients')
  return new Map([...(auto_clients ?? []).filter(({ name }) => name).map(({ ip, name }) => [ip, name] as const), ...(clients ?? []).flatMap(({ name, ids }) => ids.map(id => [id, name] as const))])
})

/** When the pause ends and how long it was, which AdGuard Home doesn't say. */
type Pause = { until: number; span: number }
let pause: Pause | null | undefined
async function pausing(ctx: Context, left: number, at: number) {
  pause ??= await ctx.store.get<Pause>('pause') ?? null
  const until = at + left
  // Each answer is a little off, which would make the time left jump.
  if (!pause || Math.abs(pause.until - until) > 5 * second) await ctx.store.set('pause', pause = { until, span: left })
  return pause
}

const iso = (at: number) => new Date(at).toISOString()
const sum = (numbers: number[]) => numbers.reduce((total, number) => total + number, 0)
const rounded = (value: number, digits: number) => Math.round(value * 10 ** digits) / 10 ** digits

function figures(stats: Stats) {
  // Versions that don't know `recent` answer with every hour they keep.
  const asked = stats.dns_queries.slice(-most.bars), at = stats.dns_queries.length - asked.length
  const blocked = asked.map((_, index) => sum([stats.blocked_filtering, stats.replaced_safebrowsing, stats.replaced_parental].map(kind => kind?.[at + index] ?? 0)))
  const requests = sum(asked), stopped = sum(blocked), reply = stats.avg_processing_time * 1000
  return { asked, blocked, requests, stopped, percent: requests ? rounded(stopped / requests * 100, 1) : 0, reply: rounded(reply, reply < 10 ? 1 : 0) }
}
const span = (count: number, unit: Stats['time_units']) => unit === 'hours' && count > 24 && count % 24 === 0 ? `${count / 24} days` : count === 1 ? unit === 'hours' ? '1 hour' : '1 day' : `${count} ${unit}`

const off = 'Statistics are off in AdGuard Home.'

async function protectionReport(ctx: Context) {
  const { protection_enabled: on, protection_disabled_duration: left, running, at } = await status(ctx)
  const stats = await statistics(ctx).catch(() => null)
  const state = !running ? 'stopped' : on ? 'on' : left > 0 ? 'paused' : 'off'
  const now = state === 'paused' ? await pausing(ctx, left, at) : null
  const percent = stats && figures(stats).requests ? figures(stats).percent : null
  return { state, until: now && iso(now.until), readAt: iso(at), gone: now ? Math.max(0, Math.round((now.span - (now.until - at)) / second)) : 0, span: now ? Math.round(now.span / second) : 0, percent }
}

function blockedReport(stats: Stats | null) {
  if (!stats) return { note: off, period: '', start: '', percent: 0, blocked: 0, requests: 0, reply: 0, bars: [] }
  const { asked, blocked, requests, stopped, percent, reply } = figures(stats)
  const peak = Math.max(1, ...asked), period = span(asked.length, stats.time_units)
  return { note: '', period, start: `${period} ago`, percent, blocked: stopped, requests, reply,
    bars: asked.map((all, index) => ({ all: rounded(all / peak * 100, 1), blocked: rounded(blocked[index]! / peak * 100, 1) })) }
}

async function topReport(ctx: Context, { title, from }: typeof lists[number], stats: Stats | null) {
  if (!stats) return { title, note: off, period: '', items: [] }
  const names = from === 'top_clients' ? await devices(ctx).catch(() => undefined) : undefined
  const found = (stats[from] ?? []).flatMap(entry => Object.entries(entry)).slice(0, most.rows)
  return { title, note: found.length ? '' : 'Nothing yet.', period: span(stats.dns_queries.length, stats.time_units),
    items: found.map(([id, count]) => ({ name: (names?.get(id) ?? id).slice(0, 128) || 'Unknown', count, share: rounded(count / Math.max(1, found[0]![1]) * 100, 1) })) }
}

async function recentReport(ctx: Context) {
  const found = await log(ctx)
  if (!found) return { note: 'The query log is off in AdGuard Home.', items: [] }
  const names = await devices(ctx).catch(() => undefined)
  const items = new Map<string, { name: string; device: string; at: string }>()
  // A device asks for one site several ways at once, and again soon after. Its latest is enough.
  for (const { question, client, client_id, client_info, time } of found) {
    const id = `${question.name} ${client_id || client}`
    if (!items.has(id)) items.set(id, { name: question.name.slice(0, 128), device: (client_info?.name || names?.get(client_id || client) || names?.get(client) || client_id || client).slice(0, 128), at: iso(Date.parse(time)) })
  }
  return { note: items.size ? '' : 'Nothing blocked lately.', items: [...items.values()].slice(0, most.rows) }
}

function sensorValue(key: string, stats: Stats | null) {
  if (!stats) return null
  const { percent, stopped, requests, reply } = figures(stats)
  switch (key) {
    case 'sensor/percent': return { value: percent, unit: '%', digits: 1 }
    case 'sensor/blocked': return { value: stopped, digits: 0 }
    case 'sensor/requests': return { value: requests, digits: 0 }
    default: return { value: reply, unit: 'ms', digits: reply < 10 ? 1 : 0 }
  }
}

/** Trouble with one part leaves the others. Only the status decides whether AdGuard Home is there. */
const part = async <T>(ctx: Context, work: Promise<T>) => work.catch((error: Error) => { ctx.log('warn', error.message); return null })

export const { identify, catalog, refresh, invoke } = defineRuntimeModule<Settings>({
  async identify(ctx) {
    // The one answer that names nothing secret and is AdGuard Home's alone. With encryption set up it is an Apple profile.
    const response = await ctx.fetch(`${base(ctx)}/apple/doh.mobileconfig`)
    const text = await response.text()
    return /no host in query parameters and no server_name/.test(text) || (/PayloadType/.test(text) && /dnsSettings/.test(text)) ? 'AdGuard Home' : null
  },

  async catalog(ctx) {
    kept.clear()
    await status(ctx)
    return [
      { key: server, label: 'AdGuard Home', icon: 'shield', order: 0, capabilities: [protectionCapability.name, blockedCapability.name, recentCapability.name] },
      ...lists.map(({ key, label, icon }, order): RuntimeResource => ({ key, label, icon, order: order + 1, partOf: server, capabilities: [topCapability.name], ...(order ? {} : { default: true }) })),
      ...sensors.map(({ key, label, icon }, order): RuntimeResource => ({ key, label, icon, order: order + 4, partOf: server, capabilities: ['sensor.number.v1'] })),
    ]
  },

  async refresh(ctx, keys) {
    await status(ctx)
    const reports = await Promise.all(keys.map(async (key): Promise<RuntimeReport[]> => {
      if (key === server) return Promise.all([
        protectionReport(ctx).then(value => ({ key, capability: protectionCapability.name, value })),
        part(ctx, statistics(ctx).then(blockedReport)).then(value => ({ key, capability: blockedCapability.name, value })),
        part(ctx, recentReport(ctx)).then(value => ({ key, capability: recentCapability.name, value })),
      ])
      const list = lists.find(list => list.key === key)
      if (list) return [{ key, capability: topCapability.name, value: await part(ctx, statistics(ctx).then(stats => topReport(ctx, list, stats))) }]
      return [{ key, capability: 'sensor.number.v1', value: await part(ctx, statistics(ctx).then(stats => sensorValue(key, stats))) }]
    }))
    return reports.flat()
  },

  async invoke(ctx, { key, capability, action, args }) {
    if (key !== server || capability !== protectionCapability.name) return 'declined'
    const asked = Number(args.minutes) * minute
    if (action !== 'resume' && !(asked >= minute && asked <= day)) return 'declined'
    // From what is left now, which someone may have changed in AdGuard Home.
    if (action === 'extend') kept.delete('status')
    const { protection_enabled, protection_disabled_duration: left } = await status(ctx)
    if (action === 'extend' && (protection_enabled || !left)) return 'declined'
    const duration = action === 'extend' ? Math.min(day, left + asked) : asked
    const response = await call(ctx, '/protection', JSON.stringify(action === 'resume' ? { enabled: true } : { enabled: false, duration }))
    if (!response.ok) { ctx.log('warn', `AdGuard Home answered ${response.status} to ${action}.`); return 'declined' }
    // Listing again makes Haku ask at once, which shows the tap.
    kept.delete('status')
    await ctx.resources.reload()
    return 'accepted'
  },
})
