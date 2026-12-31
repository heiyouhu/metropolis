import { key, neighbors, terrain, LIMIT, type Cell } from './world'
import type { City, Lot } from './index'

export type RampShape = Cell & { limit: number; bias?: number; closed?: boolean }
export type Span = { from: number; to: number; single: boolean }
export type Design =
  | { type: 'curve'; at: Cell; bend: Cell; end: Cell; elevated: boolean; span?: Span; joins?: Cell[] }
  | { type: 'clover'; at: Cell; ramps?: Record<number, RampShape> }
export type Project = { design: Design; price: number; limit?: number; replaced: Lot[] }
export type Waypoint = Cell & { rise?: number; project?: string; ramp?: boolean; cap?: number }
export type Strip = { points: Waypoint[]; ramp: boolean; closed?: boolean }
export type Layout = { ports: Cell[]; strips: Strip[]; paths: Waypoint[][] }
export const dist = (a: Cell, b: Cell) => Math.hypot(b.x - a.x, b.z - a.z)
const smooth = (v: number) => {
  const t = Math.max(0, Math.min(1, v))
  return t * t * (3 - 2 * t)
}
export const deck = 0.44
export const tileKey = (p: Cell) => Math.round(p.x) + ',' + Math.round(p.z)
function sample(n: number, fn: (t: number) => Waypoint) {
  return Array.from({ length: n + 1 }, (_, i) => fn(i / n))
}
function even(points: Waypoint[], spacing: number) {
  const lengths = [0]
  for (let i = 1; i < points.length; i++) lengths.push(lengths[i - 1] + dist(points[i - 1], points[i]))
  const length = lengths.at(-1)!
  let i = 1
  return sample(Math.max(2, Math.round(length / spacing)), (t) => {
    const s = t * length
    while (i < points.length - 1 && lengths[i] < s) i++
    const a = points[i - 1],
      b = points[i],
      u = (s - lengths[i - 1]) / Math.max(1e-9, lengths[i] - lengths[i - 1])
    return {
      x: a.x + (b.x - a.x) * u,
      z: a.z + (b.z - a.z) * u,
      rise: (a.rise ?? 0) * (1 - u) + (b.rise ?? 0) * u,
    }
  })
}
// Routes are defined between public road nodes. Crossings inside a project
// never create graph edges. The mesh uses denser samples of these same paths.
export function layout(d: Design): Layout {
  const strips: Strip[] = [],
    paths: Waypoint[][] = []
  if (d.type === 'curve') {
    const { at: a, bend: b, end: e } = d
    const dense = even(
      sample(Math.max(24, Math.ceil((dist(a, b) + dist(b, e)) * 10)), (t) => {
        const s = 1 - t
        return {
          x: s * s * a.x + 2 * s * t * b.x + t * t * e.x,
          z: s * s * a.z + 2 * s * t * b.z + t * t * e.z,
        }
      }),
      0.115,
    )
    const span = d.span
    for (const [i, p] of dense.entries())
      p.rise = span
        ? deck * (span.from + (span.to - span.from) * smooth(i / (dense.length - 1)))
        : d.elevated
          ? deck * smooth((Math.min(i, dense.length - 1 - i) * 0.115) / 3.6)
          : 0
    strips.push({ points: dense, ramp: !!span?.single })
    // Keep the pavement alignment unchanged. Each junction cuts both
    // directed edges at the nearest station on the center line.
    const marks = [
      { i: 0, p: a },
      ...(d.joins ?? []).map((p) => ({ p, i: station(dense, p) })),
      { i: dense.length - 1, p: e },
    ].sort((u, v) => u.i - v.i)
    for (let j = 1; j < marks.length; j++) {
      const start = marks[j - 1],
        end = marks[j]
      const line = even(dense.slice(start.i, end.i + 1), 0.92)
      line[0] = start.p
      line[line.length - 1] = end.p
      if (span) {
        line[0] = { ...a, rise: deck * span.from }
        line[line.length - 1] = { ...e, rise: deck * span.to }
        if (span.single)
          for (const p of line.slice(1, -1)) {
            p.ramp = true
            p.cap = 50
          }
      }
      paths.push(line)
      if (!span?.single) paths.push([...line].reverse())
    }
    return { ports: marks.map((v) => v.p), strips, paths }
  }
  // Rotate one incoming carriageway four times in the horizontal plane.
  // Through traffic shares the approach and exit lanes with the slip roads.
  const point = (r: number, x: number, z: number, rise: number): Waypoint => {
    for (let i = 0; i < r % 4; i++) [x, z] = [-z, x]
    return { x: d.at.x + x, z: d.at.z + z, rise }
  }
  const main = (r: number, x: number) =>
    point(r, x, 0, r % 2 ? 0 : deck * smooth((6 - Math.abs(x)) / 4))
  const ports = [0, 1, 2, 3].map((r) => main(r, -7))
  for (let r = 0; r < 4; r++) {
    if (r < 2) strips.push({ points: sample(112, (t) => main(r, 14 * t - 7)), ramp: false })
    const through = sample(14, (t) => main(r, Math.round(14 * t) - 7))
    paths.push(through)
    for (const loop of [false, true]) {
      const turn = r + (loop ? 3 : 1)
      const start = loop ? 1 : -6,
        end = loop ? -1 : 6
      const side = 0.239
      const arc = sample(72, (t) => {
        const s = 1 - t
        if (loop) {
          const angle = 1.5 * Math.PI * t,
            radius = 1 - side
          return point(
            r,
            1 + radius * Math.sin(angle),
            1 - radius * Math.cos(angle),
            deck * (r % 2 ? smooth(t) : smooth(s)),
          )
        }
        return point(
          r,
          -6 * s * s * s - 3 * 4.7 * s * s * t - side * (3 * s * t * t + t * t * t),
          side * (s * s * s + 3 * s * s * t) + 3 * 4.7 * s * t * t + 6 * t * t * t,
          0,
        )
      })
      const tweak = d.ramps?.[r * 2 + Number(loop)]
      if (tweak)
        for (const [i, v] of arc.entries()) {
          // A zero derivative at both ends preserves the entrance/exit tangents.
          const t = i / (arc.length - 1),
            weight = 16 * t * t * (1 - t) * (1 - t) * (1 + (t - 0.5) * (tweak.bias ?? 0) * 0.02)
          v.x += weight * tweak.x
          v.z += weight * tweak.z
        }
      strips.push({ points: arc, ramp: true, closed: tweak?.closed })
      if (tweak?.closed) continue
      const mid = even(arc, loop ? 0.42 : 0.78)
        .slice(1, -1)
        .map((p) => ({ ...p, ramp: true, cap: tweak?.limit ?? 40 }))
      paths.push([
        ...through.slice(0, start + 8),
        ...mid,
        ...Array.from({ length: 8 - end }, (_, i) => main(turn, end + i)),
      ])
    }
  }
  return { ports, strips, paths }
}
function station(points: Cell[], p: Cell) {
  let best = 0,
    distance = Infinity
  for (let i = 0; i < points.length; i++) {
    const v = points[i],
      d = (p.x - v.x) ** 2 + (p.z - v.z) ** 2
    if (d < distance) {
      best = i
      distance = d
    }
  }
  return best
}
export function portCount(d: Design, g: Cell) {
  return d.type === 'curve' && d.joins?.some((j) => key(g) === key(j)) ? 2 : 1
}
// A junction converts the shoulders normal to the alignment into
// available approach cells. Never open a cell along the centerline.
export function shoulders(plan: Layout, p: Cell) {
  const line = plan.strips[0].points,
    i = station(line, p)
  const a = line[Math.max(0, i - 3)],
    b = line[Math.min(line.length - 1, i + 3)]
  const horizontal = Math.abs(b.x - a.x) >= Math.abs(b.z - a.z)
  return neighbors(p).filter(
    (n) => (horizontal ? n.x === p.x : n.z === p.z) && dist(n, line[station(line, n)]) > 0.56,
  )
}
export function footprint(plan: Layout) {
  const cells = new Map<string, Cell>()
  for (const { points, ramp } of plan.strips)
    for (const p of points) {
      const x = Math.round(p.x),
        z = Math.round(p.z)
      for (let i = x - 1; i <= x + 1; i++)
        for (let j = z - 1; j <= z + 1; j++) {
          const dx = Math.max(0, Math.abs(p.x - i) - 0.48),
            dz = Math.max(0, Math.abs(p.z - j) - 0.48)
          if (dx * dx + dz * dz < (ramp ? 0.16 : 0.395) ** 2) cells.set(i + ',' + j, { x: i, z: j })
        }
    }
  for (const p of plan.ports) cells.delete(key(p))
  if (plan.strips.length === 1)
    for (const g of plan.ports.slice(1, -1)) for (const n of shoulders(plan, g)) cells.delete(key(n))
  return [...cells.values()]
}
const inBounds = (p: Cell) => p && [p.x, p.z].every((n) => Number.isFinite(n) && Math.abs(n) <= LIMIT)
export function acceptable(d: Design) {
  if (!d || !inBounds(d.at) || !Number.isInteger(d.at.x) || !Number.isInteger(d.at.z)) return false
  if (d.type === 'clover')
    return (
      Math.max(Math.abs(d.at.x), Math.abs(d.at.z)) <= LIMIT - 7 &&
      (d.ramps === undefined ||
        (!!d.ramps &&
          typeof d.ramps === 'object' &&
          Object.entries(d.ramps).every(
            ([k, v]) =>
              /^[0-7]$/.test(k) &&
              inBounds(v) &&
              (v.closed === undefined || typeof v.closed === 'boolean') &&
              (v.bias === undefined || (Number.isInteger(v.bias) && Math.abs(v.bias) <= 100)) &&
              [25, 30, 40, 50].includes(v.limit) &&
              Math.hypot(v.x, v.z) <= (Number(k) % 2 ? 0.62 : 2.45),
          )))
    )
  if (
    d.type !== 'curve' ||
    !inBounds(d.bend) ||
    !inBounds(d.end) ||
    typeof d.elevated !== 'boolean' ||
    !Number.isInteger(d.end.x) ||
    !Number.isInteger(d.end.z)
  )
    return false
  if (d.joins !== undefined) {
    if (!Array.isArray(d.joins) || d.elevated || d.joins.length > 192) return false
    const line = layout({ ...d, joins: undefined }).strips[0].points
    const used: Cell[] = [d.at, d.end]
    for (const p of d.joins) {
      if (
        !inBounds(p) ||
        !Number.isInteger(p.x) ||
        !Number.isInteger(p.z) ||
        dist(line[station(line, p)], p) > 0.53 ||
        used.some((g) => dist(g, p) < 1.9)
      )
        return false
      used.push(p)
    }
  }
  const a = d.at,
    b = d.bend,
    c = d.end
  if (d.span !== undefined) {
    const v = d.span
    if (
      !v ||
      !d.elevated ||
      typeof v.single !== 'boolean' ||
      ![0, 1, 2].includes(v.from) ||
      ![0, 1, 2].includes(v.to) ||
      !(v.from || v.to) ||
      dist(a, c) < Math.max(3, 4 * Math.abs(v.from - v.to))
    )
      return false
  } else if (dist(a, c) < (d.elevated ? 7 : 2)) return false
  // Minimum curvature radius prevents folded sidewalks at hairpins.
  const u = b.x - a.x,
    v = b.z - a.z,
    h = c.x - b.x - u,
    k = c.z - b.z - v
  const t = Math.min(1, Math.max(0, -(u * h + v * k) / (h * h + k * k || 1)))
  const speed = Math.hypot(u + t * h, v + t * k)
  return speed > 0.45 && 2 * speed ** 3 >= Math.abs(u * k - v * h) * 0.82
}
export const projects = (c: City) => Object.entries(c.projects ?? {})
export function portAt(c: City, k: string) {
  return !!c.lots[k]?.ports
}
function floorAt(d: Design, p: Cell) {
  return d.type === 'curve' && d.span ? (key(d.at) === key(p) ? d.span.from : d.span.to) : 0
}
export function estimate(c: City, d: Design) {
  const fail = (error: string) => ({ error, cost: 0, cells: [] as Cell[] })
  if (!acceptable(d))
    return fail(
      d.type === 'curve' && d.span
        ? '每升降一层至少 4 格，同层至少 3 格，避免急弯'
        : d.type === 'curve'
          ? '弯道过急或端点太近，请调整控制点'
          : '立交超出地图边界',
    )
  const plan = layout(d),
    cells = footprint(plan)
  let cost =
    d.type === 'clover'
      ? 16800
      : Math.ceil((plan.strips[0].points.length - 1) * 0.115) *
        (d.span?.single ? 320 : d.elevated ? 450 : 185)
  for (const p of plan.ports) {
    const l = c.lots[key(p)]
    const level = floorAt(d, p)
    if (l && (l.deck ?? 0) !== level) return fail('接口层高不一致，请选择相同层级')
    if (
      terrain(p, c.seed) !== '陆地' ||
      (l && (l.kind !== 'road' || l.part || ['flyover', 'oneway', 'tunnel'].includes(l.mode ?? '')))
    )
      return fail('接口需放在陆地或双向道路上')
    if (!l) cost += 100
  }
  for (const p of cells) {
    const l = c.lots[key(p)],
      g = terrain(p, c.seed)
    if (l?.under) return fail('已有高架跨越该路段')
    if (l?.part && d.type === 'curve' && d.span) {
      const lower = c.projects![l.part].design
      if (lower.type === 'curve' && lower.elevated) {
        const below = layout(lower).strips[0].points
        if (
          plan.strips[0].points.some(
            (v) =>
              dist(v, p) < 1.3 &&
              below.some((u) => dist(u, v) < 0.88 && (v.rise ?? 0) - (u.rise ?? 0) < 0.36),
          )
        )
          return fail('两层桥面净空不足')
        continue
      }
    }
    if (l?.kind === 'road' && !l.part && !l.ports && d.type === 'curve' && d.elevated) {
      if (
        l.mode === 'flyover' ||
        l.mode === 'tunnel' ||
        plan.strips[0].points.some((v) => dist(v, p) < 1.1 && (v.rise ?? 0) < 0.36)
      )
        return fail('高架净空不足，请延长引道')
      continue
    }
    if (
      l &&
      (d.type !== 'clover' ||
        l.kind !== 'road' ||
        l.part ||
        (p.x !== d.at.x && p.z !== d.at.z) ||
        portAt(c, key(p)))
    )
      return fail('线路与已有设施冲突')
    if (g !== '陆地' && !(g === '水域' && d.type === 'curve' && d.elevated))
      return fail('请选择平地，跨水请用曲线高架')
  }
  if (!cells.some((p) => !c.lots[key(p)] || d.type === 'clover')) return fail('超出可建设边界')
  if (cost > c.cash) return fail('资金不足')
  return { error: '', cost, cells }
}
export function construct(c: City, design: Design, cells: Cell[], cost: number) {
  const id = key(cells.find((p) => !c.lots[key(p)] || design.type === 'clover')!)
  const replaced: Lot[] = []
  const base = { kind: 'road' as const, level: 1, born: Math.floor(c.tick / 24) }
  for (const p of layout(design).ports) {
    const g = (c.lots[key(p)] ??= { ...base, x: p.x, z: p.z, mode: 'highway' })
    const floor = floorAt(design, p)
    if (floor) {
      g.deck = floor
      g.control ??= 'yield'
    }
    g.ports = (g.ports ?? 0) + 1
  }
  for (const p of cells) {
    const k = key(p)
    if (c.lots[k] && design.type === 'curve') {
      c.lots[k].under = id
      continue
    }
    if (c.lots[k]) replaced.push(c.lots[k])
    c.lots[k] = { ...base, ...p, mode: 'highway', part: id }
  }
  ;(c.projects ??= {})[id] = { design, price: cost, replaced }
}
export function validProjects(c: City) {
  if (
    c.projects !== undefined &&
    (!c.projects || typeof c.projects !== 'object' || Array.isArray(c.projects))
  )
    return false
  const occupied = new Set<string>(),
    ports = new Map<string, number>()
  for (const [id, p] of projects(c)) {
    if (
      !p ||
      !acceptable(p.design) ||
      !Number.isSafeInteger(p.price) ||
      p.price < 0 ||
      !Array.isArray(p.replaced) ||
      (p.limit !== undefined && ![30, 40, 50, 60, 70, 90].includes(p.limit))
    )
      return false
    const plan = layout(p.design)
    if (c.lots[id]?.part !== id) return false
    for (const g of plan.ports) {
      ports.set(key(g), (ports.get(key(g)) ?? 0) + portCount(p.design, g))
      if (
        (c.lots[key(g)]?.deck ?? 0) !== floorAt(p.design, g) ||
        c.lots[key(g)]?.kind !== 'road' ||
        c.lots[key(g)].part
      )
        return false
    }
    for (const cell of footprint(plan)) {
      const k = key(cell)
      const l = c.lots[k]
      if (
        !l ||
        l.kind !== 'road' ||
        (l.part !== id && !(p.design.type === 'curve' && p.design.elevated && l.under === id))
      )
        return false
      occupied.add(k)
    }
    if (p.replaced.some((l) => !l || l.kind !== 'road' || l.part || c.lots[key(l)]?.part !== id))
      return false
  }
  return Object.values(c.lots).every(
    (l) =>
      (!l.deck || !!l.ports) &&
      (l.under === undefined || !!c.projects?.[l.under]) &&
      (l.ports ?? 0) === (ports.get(key(l)) ?? 0) &&
      ((l.part === undefined && l.under === undefined) || occupied.has(key(l))),
  )
}
