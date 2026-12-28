import { clock, concat, defineComplication, fmt, iconWhen, input } from 'haku-sdk/widgets'
import { protection as capability } from './capabilities.ts'
import { sample } from './protection.ts'

const source = input('protection', capability.name)
const state = source.field('state'), until = source.field('until')
// A pause ends between two reports, so the display's own clock decides.
const on = [{ any: [{ field: state, equals: 'on' }, { field: until, before: clock.now }] }]
const paused = [{ field: state, equals: 'paused' }]
const text = fmt.when(on, 'Protected', fmt.when(paused, fmt.when([{ field: until, present: true }], concat('Paused · ', fmt.until(until, { style: 'largest' })), 'Paused'),
  fmt.when([{ field: state, equals: 'stopped' }], 'DNS stopped', 'Protection off')))

const protection = defineComplication({
  key: 'satorusaka.adguard-home.protection-reading', release: '1.0.0', title: 'Protection', shape: 'inline', inputs: [source],
  content: { icon: iconWhen(on, 'verified_user', iconWhen(paused, 'pause_circle', 'gpp_bad')), text, label: 'AdGuard Home', spoken: concat('AdGuard Home: ', text), short: 'AdGuard' },
  preview: { at: '2026-12-12T10:09:30', zone: 'Asia/Singapore', reports: { protection: sample } },
})

export const complications = [protection]
