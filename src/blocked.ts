import { add, capsule, frame, icon, input, mapClamp, modify, paint, preview, rect, repeatList, scene, sceneSize, stack, sub, value, when, widget } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetRef } from 'haku-sdk/widgets'
import { blocked as capability, most } from './capabilities.ts'
import { apart, column, heading, line, lines, name, note, palette, quiet, row, size, spread, wide } from './parts.ts'

const blocked = input('blocked', capability.name)
const f = (field: string) => blocked.field(field)
const counting = { field: f('note'), equals: '' }, silent = { ...counting, not: true as const }

/** Every bar is what was asked, with what was blocked at its foot. */
const graph = (height: number, gap: number) => modify(repeatList(f('bars'), { limit: most.bars, axis: 'horizontal', gap, fill: true, item: bar => {
  const all = mapClamp(bar.all!, 0, 100, 2, height), part = mapClamp(bar.blocked!, 0, 100, 0, height)
  return scene('fill', [rect(0, sub(height, all), sceneSize.width, all, 'other', 1.5), rect(0, sub(height, part), sceneSize.width, part, 'good', 1.5)], { equivalent: add(bar.all!, 0) })
} }), frame({ width: 'fill', height }))
const baseline = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'baseline', justify: 'start', gap }, ...nodes)
const number = (field: WidgetRef, points: number, digits = 0) => value(field, { digits, typography: size(points, 'light') })
const share = (points: number, unit: number) => baseline(2, number(f('percent'), points, 1), quiet('%', unit))
/** From a million on, a smaller size keeps to its column. */
const large = (field: WidgetRef) => lines(0, when(number(field, 20), { field, above: 999_999, not: true }), when(number(field, 15), { field, above: 999_999 }))
const fact = (label: string, figure: WidgetNode) => wide(lines(0, quiet(label), figure))
const top = heading('shield', 'Blocked', when(quiet(f('period')), counting))
/** Whole milliseconds will do from 10. */
const whole = { field: f('reply'), above: 9.95 }
const either = (counted: WidgetNode, bare = lines(4, heading('shield', 'Blocked'), note(f('note')))) => column(0, when(counted, counting), when(bare, silent))

const base = widget('satorusaka.adguard-home.blocked', '1.0.0', 'Blocked', [blocked], {
  '4x4': either(spread(10, top, share(48, 20), lines(5, graph(104, 4), apart(8, quiet(f('start'), 11, 'tertiary'), quiet('Now', 11, 'tertiary'))),
    row(12, fact('Blocked', large(f('blocked'))), fact('Requests', large(f('requests'))), fact('Reply time', baseline(3, when(number(f('reply'), 20), whole), when(number(f('reply'), 20, 1), { ...whole, not: true }), quiet('ms')))))),
  '4x2': either(spread(6, top, row(16, modify(lines(2, share(32, 15), line(3, value(f('blocked'), { digits: 0, level: 'secondary', typography: size(12) }), quiet('blocked'))), frame({ width: 112 })), wide(graph(80, 3))))),
  '2x2': either(spread(4, heading('shield', 'Blocked'), share(34, 16), graph(38, 2))),
  '2x1': capsule(row(12, paint(icon('shield', undefined, 24, true), 'good'), wide(lines(0, line(0, when(value(f('percent'), { digits: 1, unit: '%', unitStyle: 'compact', typography: size(16, 'medium') }), counting), when(name('No data', 14), silent)), when(quiet('blocked'), counting))))),
}, {}, palette)

const all = [18, 12, 9, 8, 8, 14, 42, 66, 52, 38, 34, 37, 48, 44, 36, 39, 46, 62, 84, 96, 100, 88, 61, 30], part = [40, 50, 55, 60, 55, 40, 28, 24, 26, 30, 31, 28, 25, 27, 30, 30, 28, 26, 25, 27, 26, 24, 29, 36]
export const sample = { note: '', period: '24 hours', start: '24 hours ago', percent: 28.4, blocked: 12408, requests: 43690, reply: 14, bars: all.map((asked, index) => ({ all: asked, blocked: Math.round(asked * part[index]! / 100) })) }
export default preview(base, { reports: { blocked: sample } })
