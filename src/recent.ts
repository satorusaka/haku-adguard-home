import { icon, input, paint, preview, value, when, widget } from 'haku-sdk/widgets'
import { most, recent as capability } from './capabilities.ts'
import { column, heading, lines, name, note, palette, quiet, row, rows, size, wide } from './parts.ts'

const recent = input('recent', capability.name)
const f = (field: string) => recent.field(field)
const some = { field: f('note'), equals: '' }, none = { ...some, not: true as const }
const title = heading('block', 'Just blocked')

const base = widget('satorusaka.adguard-home.recent', '1.0.0', 'Just blocked', [recent], {
  '4x3..4x8': column(6, title, when(rows(f('items'), { limit: most.rows, air: 5, row: item => row(10, paint(icon('block', undefined, 18), 'bad'), wide(lines(1, name(item.name!), quiet(item.device!, 11, 'tertiary'))),
    value(item.at!, { format: 'duration', direction: 'since', style: 'largest', level: 'secondary', typography: size(12), words: { zero: 'Now' } })) }), some), when(note(f('note')), none)),
  '4x2': column(4, title, when(rows(f('items'), { limit: most.rows, air: 3, row: item => row(8, wide(name(item.name!)), quiet(item.device!)) }), some), when(note(f('note')), none)),
}, {}, palette)

const item = (name: string, device: string, at: string) => ({ name, device, at: `2026-12-12T0${at}Z` })
export const sample = { note: '', items: [
  item('samsungads.com', 'Living room TV', '2:09:22'), item('app-measurement.com', 'Anna’s iPhone', '2:08:49'), item('graph.facebook.com', 'Kitchen iPad', '2:08:15'), item('doubleclick.net', 'Office PC', '2:07:20'),
  item('scorecardresearch.com', 'Living room TV', '2:06:20'), item('tracking.miui.com', 'Robot vacuum', '2:02:30'), item('metrics.icloud.com', 'Anna’s iPhone', '1:59:20'),
] }
export default preview(base, { at: '2026-12-12T10:09:30', zone: 'Asia/Singapore', reports: { recent: sample } })
