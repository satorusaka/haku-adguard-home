import { input, preview, value, when, widget } from 'haku-sdk/widgets'
import { most, top as capability } from './capabilities.ts'
import { bar, column, heading, lines, name, note, palette, quiet, row, rows, size, wide } from './parts.ts'
import type { Item } from './parts.ts'

const top = input('top', capability.name)
const f = (field: string) => top.field(field)
const some = { field: f('note'), equals: '' }, none = { ...some, not: true as const }
const title = heading('format_list_numbered', f('title'), quiet(f('period')))
const line = (item: Item) => row(8, wide(name(item.name!)), value(item.count!, { digits: 0, level: 'secondary', typography: size(12) }))
const barred = (item: Item) => lines(4, line(item), bar(item.share!, 4, 'good'))

const base = widget('satorusaka.adguard-home.top', '1.0.0', 'Top list', [top], {
  '4x3..4x8': column(6, title, when(rows(f('items'), { limit: most.rows, air: 5, row: barred }), some), when(note(f('note')), none)),
  '4x2': column(4, title, when(rows(f('items'), { limit: most.rows, air: 3, row: line }), some), when(note(f('note')), none)),
}, {}, palette)

export const list = (title: string, items: [name: string, count: number][]) => ({ title, note: '', period: '24 hours', items: items.map(([name, count]) => ({ name, count, share: Math.round(count / items[0]![1] * 100) })) })
export const sample = list('Most blocked', [['graph.facebook.com', 2140], ['app-measurement.com', 1862], ['doubleclick.net', 1317], ['samsungads.com', 964], ['scorecardresearch.com', 611], ['adservice.google.com', 402], ['metrics.icloud.com', 287], ['tracking.miui.com', 210]])
export default preview(base, { reports: { top: sample } })
