// What the four widgets share: their colours and the small pieces they are made of.
import { fitList, frame, glide, icon, level, mapClamp, modify, padding, rect, scene, sceneSize, stack, text, value } from 'haku-sdk/widgets'
import type { WidgetNode, WidgetPredicate, WidgetRef } from 'haku-sdk/widgets'

export type Item = Readonly<Record<string, WidgetRef>>
type Words = string | WidgetRef
type Glyph = Parameters<typeof icon>[0]

export const palette = {
  good: { light: '#1f9d55', dark: '#4cd97b' }, warn: { light: '#b86e00', dark: '#f5b83d' }, bad: { light: '#d1372c', dark: '#ff6b5e' },
  idle: { light: '#a3a4a8', dark: '#6a6b70' }, rail: { light: '#dbdbd8', dark: '#313236' },
  other: { light: '#c9cbd0', dark: '#46484e' },
}

/** Room for the tails of g and y, which a line's own height cuts off. */
export const size = (size: number, weight: 'light' | 'regular' | 'medium' = 'regular') => ({ size, weight, leading: 'normal' as const })
export const is = (field: WidgetRef, equals: string | boolean | number): WidgetPredicate => ({ field, equals })

export const row = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', gap, fill: true }, ...nodes)
export const line = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', justify: 'start', gap }, ...nodes)
export const apart = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center', justify: 'between', gap }, ...nodes)
export const lines = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', gap }, ...nodes)
export const column = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', justify: 'start', gap, fill: true }, ...nodes)
export const spread = (gap: number, ...nodes: WidgetNode[]) => stack({ axis: 'vertical', align: 'stretch', justify: 'between', gap, fill: true }, ...nodes)
export const wide = (node: WidgetNode) => modify(node, frame({ width: 'fill' }))
/** Nodes that take turns, each behind its own condition. */
export const either = (...nodes: WidgetNode[]) => stack({ axis: 'horizontal', align: 'center' }, ...nodes)

export const name = (words: Words, points = 13) => text(words, 'body', { ...size(points, 'medium'), lines: 1 })
export const quiet = (words: Parameters<typeof text>[0], points = 12, ink: 'secondary' | 'tertiary' = 'secondary') => level(text(words, 'body', { ...size(points), lines: 1 }), ink)
export const heading = (glyph: Glyph, title: Words, ...end: WidgetNode[]) => apart(8, line(6, level(icon(glyph, undefined, 16), 'secondary'), level(name(title), 'secondary')), ...end)
export const bar = (percent: WidgetRef, height: number, ink: string) => modify(scene('fill', [
  rect(0, 0, sceneSize.width, height, 'rail', height / 2), glide(rect(0, 0, mapClamp(percent, 0, 100, 0, sceneSize.width), height, ink, height / 2)),
], { equivalent: percent, fallback: 'No count' }), frame({ width: 'fill', height }))

/** As many whole rows as fit, the first ones. */
export const rows = (source: WidgetRef, of: { limit: number; air: number; row: (item: Item) => WidgetNode }) =>
  fitList(source, { limit: of.limit, remainder: false, row: item => modify(column(0, of.row(item)), padding({ horizontal: 0, vertical: of.air })) })
/** What a tile says when it has nothing else to show. */
export const note = (words: Words) => level(text(words, 'body', { ...size(13), lines: 3 }), 'secondary')
