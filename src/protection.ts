import { button, capsule, clock, icon, input, paint, preview, progress, setting, text, toggleSetting, value, when, widget } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetPredicate } from 'haku-sdk/widgets'
import { protection as capability } from './capabilities.ts'
import { either, is, line, lines, palette, quiet, row, size, spread, wide } from './parts.ts'

const protection = input('protection', capability.name)
const f = (field: string) => protection.field(field)
const settings = { control: toggleSetting('Allow pausing', true) }

// A pause ends between two reports, so the display's own clock decides.
const on: WidgetPredicate = { any: [{ field: f('state'), equals: 'on' }, { field: f('until'), before: clock.now }] }
const paused: WidgetPredicate = { field: f('until'), after: clock.now }
const off = is(f('state'), 'off'), stopped = is(f('state'), 'stopped')
const allowed = is(setting(settings, 'control'), true), locked = is(setting(settings, 'control'), false)
const counted: WidgetPredicate = { field: f('percent'), present: true }

/** One node per state. */
const states = (of: Record<'on' | 'paused' | 'off' | 'stopped', WidgetNode>) => either(when(of.on, on), when(of.paused, paused), when(of.off, off), when(of.stopped, stopped))
const mark = (points: number) => states({
  on: paint(icon('verified_user', 'Protection on', points, true), 'good'), paused: paint(icon('pause_circle', 'Paused', points, true), 'warn'),
  off: paint(icon('gpp_bad', 'Protection off', points, true), 'bad'), stopped: paint(icon('error', 'DNS stopped', points, true), 'bad'),
})
const strong = (words: string, points: number) => text(words, 'body', { ...size(points, 'medium'), lines: 1 })
const word = (points: number) => states({ on: strong('Protected', points), paused: strong('Paused', points), off: strong('Off', points), stopped: strong('Stopped', points) })
const share = (points: number) => value(f('percent'), { digits: 0, unit: '%', unitStyle: 'compact', level: 'secondary', typography: size(points) })
const time = { format: 'duration', direction: 'until', style: 'largest', words: { zero: 'Under 1 min' } } as const
const under = (points: number) => states({
  on: when(line(4, share(points), quiet('blocked', points)), counted), paused: line(3, value(f('until'), { ...time, level: 'secondary', typography: size(points) }), quiet('left', points)),
  off: quiet('Nothing is blocked', points), stopped: quiet('DNS isn’t running', points),
})

type Look = Omit<NonNullable<Parameters<typeof button>[2]>, 'label' | 'args'>
const pause = (minutes: number, label: string, look: Look) => button(undefined, protection.action('pause'), { ...look, label, args: { minutes } })
const resume = (label: string, look: Look) => button(undefined, protection.action('resume'), { ...look, label, look: 'accent', color: 'good' })
const small = { shape: 'round', size: 'small', show: 'icon', filled: true } as const

const base = widget('satorusaka.adguard-home.protection', '1.0.0', 'Protection', [protection], {
  '4x2': spread(6, row(12, mark(40), wide(lines(0, line(0, word(20)), line(0, under(13))))),
    when(lines(6, quiet('Pause for'), row(8, pause(5, '5 min', { shape: 'wide' }), pause(30, '30 min', { shape: 'wide' }), pause(60, '1 hour', { shape: 'wide' }))), on, allowed),
    when(lines(12, progress(f('gone'), f('span'), { at: f('readAt'), running: { field: f('state'), equals: 'paused' } }),
      when(row(8, button(undefined, protection.action('extend'), { label: 'Add 30 min', shape: 'wide', args: { minutes: 30 } }), resume('Turn on now', { shape: 'wide' })), allowed)), paused),
    when(row(8, resume('Turn on', { shape: 'wide' })), off, allowed)),
  '2x2': spread(4, line(0, mark(36)), lines(0, line(0, word(16)), line(0, under(12))),
    when(row(0, pause(5, 'Pause 5 min', { shape: 'wide' })), on, allowed), when(row(0, resume('Turn on', { shape: 'wide' })), paused, allowed), when(row(0, resume('Turn on', { shape: 'wide' })), off, allowed)),
  '2x1': capsule(row(7, mark(24), wide(lines(0, line(0, when(word(15), locked), when(states({ on: strong('On', 15), paused: value(f('until'), { ...time, words: { zero: '1 min' }, typography: size(13, 'medium') }), off: strong('Off', 15), stopped: strong('Stopped', 15) }), allowed)),
    line(0, when(under(12), locked), when(either(when(share(12), on, counted), when(quiet('left'), paused), when(quiet('No DNS'), stopped)), allowed)))),
    when(pause(5, 'Pause for 5 minutes', { ...small, icon: 'pause' }), on, allowed), when(resume('Turn on', { ...small, icon: 'play_arrow' }), paused, allowed), when(resume('Turn on', { ...small, icon: 'play_arrow' }), off, allowed))),
}, settings, palette)

export const sample = { state: 'on', until: null, readAt: '2026-12-12T02:09:30Z', gone: 0, span: 0, percent: 28.4 }
export default preview(base, { at: '2026-12-12T10:09:30', zone: 'Asia/Singapore', reports: { protection: sample } })
