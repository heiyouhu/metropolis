import {
  acceptable,
  dist,
  layout,
  shoulders,
  footprint,
  type Design,
  type RampShape,
  type Layout,
} from './alignments'
import { key, terrain, type Cell } from './world'
import type { City } from './index'

export type RampEdit = { type: 'ramp'; id: string; index: number; shape: RampShape }
export const rampNames = [
  '西 → 南',
  '西 → 北',
  '北 → 西',
  '北 → 东',
  '东 → 北',
  '东 → 南',
  '南 → 东',
  '南 → 西',
]
export const rampLine = (plan: Layout, index: number) => plan.strips.filter((s) => s.ramp)[index].points
export function redesign(c: City, e: RampEdit) {
  const d = c.projects?.[e.id]?.design
  if (d?.type !== 'clover' || !Number.isInteger(e.index) || e.index < 0 || e.index >= 8) return
  return { ...d, ramps: { ...d.ramps, [e.index]: e.shape } }
}
export function checkRamp(c: City, e: RampEdit) {
  const fail = (error: string) => ({ error, cost: 0, cells: [] as Cell[] })
  const d = redesign(c, e)
  if (!d || !acceptable(d)) return fail('超出可调整范围，请靠近原匝道')
  const plan = layout(d),
    arc = rampLine(plan, e.index)
  const others = plan.strips.filter((s) => s.ramp && s.points !== arc)
  for (let i = 1; i < arc.length - 1; i++) {
    const a = arc[i - 1],
      b = arc[i],
      v = arc[i + 1]
    const cross = Math.abs((b.x - a.x) * (v.z - b.z) - (b.z - a.z) * (v.x - b.x))
    if (dist(a, b) < 0.016 || dist(a, b) * dist(b, v) * dist(a, v) < 0.84 * cross)
      return fail('转弯半径太小')
    if (i > 13 && i < 59) {
      const edge = Math.min(Math.abs(b.x - d.at.x), Math.abs(b.z - d.at.z))
      if (
        edge < 0.48 ||
        others.some((s) => s.points.some((p) => dist(p, b) < 0.32 && Math.abs(p.rise! - b.rise!) < 0.2))
      )
        return fail('与主线或相邻匝道冲突')
    }
  }
  const cells = footprint(plan)
  for (const p of cells) {
    const l = c.lots[key(p)]
    if (terrain(p, c.seed) !== '陆地' || (l && l.part !== e.id)) return fail('用地被占用或地形不符')
  }
  const old = c.projects![e.id].design
  const prev = old.type === 'clover' ? old.ramps?.[e.index] : undefined
  const cost =
    dist(prev ?? { x: 0, z: 0 }, e.shape) < 0.001 && (prev?.bias ?? 0) === (e.shape.bias ?? 0) ? 0 : 350
  return cost > c.cash ? fail('资金不足') : { error: '', cost, cells }
}
export function modifyRamp(c: City, e: RampEdit, cells: Cell[]) {
  const project = c.projects![e.id]
  project.design = redesign(c, e)!
  const keys = new Set(cells.map(key))
  for (const [k, l] of Object.entries(c.lots)) if (l.part === e.id && !keys.has(k)) delete c.lots[k]
  for (const p of cells)
    c.lots[key(p)] ??= {
      ...p,
      part: e.id,
      level: 1,
      kind: 'road',
      mode: 'highway',
      limit: project.limit,
      born: Math.floor(c.tick / 24),
    }
}
export function connection(c: City, p: Cell) {
  const id = c.lots[key(p)]?.part,
    d = id && c.projects?.[id]?.design
  if (!id || !d || d.type !== 'curve' || d.elevated || id === key(p)) return
  const design: Design = { ...d, joins: [...(d.joins ?? []), { x: p.x, z: p.z }] }
  if (!acceptable(design)) return
  const release = shoulders(layout(design), p)
    .map(key)
    .filter((k) => c.lots[k]?.part === id)
  if (!release.includes(id)) return { id, design, release }
}
export function connect(c: City, p: Cell) {
  const { id, design, release } = connection(c, p)!
  for (const k of release) delete c.lots[k]
  c.projects![id].design = design
  const l = c.lots[key(p)]
  delete l.part
  l.ports = 2
}
