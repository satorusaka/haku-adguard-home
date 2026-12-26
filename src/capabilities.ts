import { defineCapability } from 'haku-sdk/extension'

const count = { type: 'number' } as const
const words = (maxLength: number) => ({ type: 'string', maxLength }) as const
const time = { type: 'string', maxLength: 32, nullable: true } as const
const object = <P extends Record<string, unknown>>(properties: P) => ({ type: 'object' as const, required: Object.keys(properties), properties })
const list = <I>(maxItems: number, items: I) => ({ type: 'array' as const, maxItems, items })

/** The most rows of a list and bars of the graph. */
export const most = { rows: 40, bars: 24 }

/**
 * `off` stays off until someone turns it on, and `stopped` answers no device at all. A pause runs from `gone` to `span`
 * seconds, as read at `readAt`, and ends at `until`. `percent` is null without statistics.
 */
export const protection = defineCapability({
  name: 'satorusaka.adguard-home.protection.v1',
  report: object({ state: { type: 'string', maxLength: 8, enum: ['on', 'paused', 'off', 'stopped'] }, until: time, readAt: words(32), gone: count, span: count, percent: { type: 'number', nullable: true } }),
  actions: { pause: { args: object({ minutes: count }) }, extend: { args: object({ minutes: count }) }, resume: { args: object({}) } },
})

/** `all` and `blocked` of a bar are out of 100, the busiest bar. `note` says why there are no numbers. */
export const blocked = defineCapability({
  name: 'satorusaka.adguard-home.blocked.v1',
  report: object({ note: words(64), period: words(24), start: words(24), percent: count, blocked: count, requests: count, reply: count, bars: list(most.bars, object({ all: count, blocked: count })) }),
  actions: {},
})

/** One list. AdGuard Home counts it over all the time it keeps statistics for. */
export const top = defineCapability({
  name: 'satorusaka.adguard-home.top.v1',
  report: object({ title: words(32), note: words(64), period: words(24), items: list(most.rows, object({ name: words(128), count, share: count })) }),
  actions: {},
})

export const recent = defineCapability({
  name: 'satorusaka.adguard-home.recent.v1',
  report: object({ note: words(64), items: list(most.rows, object({ name: words(128), device: words(128), at: words(32) })) }),
  actions: {},
})
