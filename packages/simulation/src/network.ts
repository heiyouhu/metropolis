import { laneRouter } from './lanes'
export { navigate, type PathPlan } from './lanes'
import { projects, layout, tileKey, type Waypoint } from './alignments'
import { neighbors, key, hash, type Cell } from './world'
import type { City, Lot } from './index'

export type Route = {
  personal?: boolean
  points: Waypoint[]
  lanes?: number[]
  mode: 'car' | 'bus' | 'rail' | 'metro' | 'truck'
}
export type Network = ReturnType<typeof network>
export const roadAt = (c: City, p: Cell) =>
  c.lots[key(p)]?.kind === 'road' && !c.lots[key(p)].part && !c.lots[key(p)].deck
export const junction = (c: City, p: Cell) =>
  !c.lots[key(p)]?.part &&
  c.lots[key(p)]?.mode !== 'flyover' &&
  (c.lots[key(p)]?.deck ? 0 : neighbors(p).filter((n) => roadAt(c, n)).length) +
    (c.lots[key(p)]?.ports ?? 0) >=
    3
export function exits(c: City, p: Cell, from?: Cell) {
  const l = c.lots[key(p)]
  return neighbors(p).filter((n, i) => {
    const dest = c.lots[key(n)]
    return (
      dest?.kind === 'road' &&
      !dest.part &&
      !dest.deck &&
      !l.deck &&
      (dest.mode !== 'oneway' || dest.dir !== (i + 2) % 4) &&
      (l?.mode !== 'oneway' || l.dir === i) &&
      (l?.mode !== 'flyover' || !from || (from.x === p.x ? n.x === p.x : n.z === p.z))
    )
  })
}
export function speedLimit(l: Lot) {
  return (
    l.limit ?? (l.mode === 'highway' ? 90 : l.mode === 'boulevard' ? 60 : l.mode === 'tunnel' ? 40 : 50)
  )
}

export function route(c: City, start: Cell, end: Cell, flow: Record<string, number> = {}) {
  return laneRouter(
    c,
    Object.values(c.lots).filter((l) => l.kind === 'road' && !l.part),
  )(start, end, flow).points
}
// Router work arrays remain in the Worker. The public snapshot stays cloneable.
const routers = new WeakMap<object, ReturnType<typeof laneRouter>>()
export function planner(c: City, net: Network) {
  return (
    routers.get(net) ??
    laneRouter(
      c,
      Object.values(c.lots).filter((l) => l.kind === 'road' && !l.part),
    )
  )
}
export function network(c: City) {
  const lots = Object.values(c.lots),
    roads = lots.filter((l) => l.kind === 'road' && !l.part),
    routes: Route[] = [],
    flow: Record<string, number> = {}
  const find = laneRouter(c, roads)
  const gate = (l: Lot) => neighbors(l).find((n) => roadAt(c, n))
  const gates = (kinds: string[]) =>
    lots
      .filter((l) => kinds.includes(l.kind))
      .flatMap((l) => {
        const g = gate(l)
        return g ? Array<Cell>(l.level).fill(g) : []
      })
  const homes = gates(['home']),
    work = gates(['plant', 'shop', 'office', 'school', 'hospital'])
  const plants = gates(['plant', 'power']),
    shops = gates(['shop', 'office'])
  let lines = 0
  for (const mode of ['bus', 'metro', 'rail'] as const) {
    const stops = lots.filter((l) => l.kind === mode && gate(l))
    for (let i = 1; i < stops.length; i++) {
      const a = stops[i - 1],
        b = stops[i]
      const { points, lanes } =
        mode === 'bus' ? find(gate(a)!, gate(b)!) : { points: [a, b], lanes: undefined }
      if (points.length > 1) {
        routes.push({ points, lanes, mode })
        lines++
      }
    }
  }
  const demand = homes.length * 0.42 + work.length * 0.37 + plants.length * 0.9
  const count = Math.min(
    Math.max(480, Math.min(1200, Math.floor(lots.length * 0.26))),
    Math.ceil(Math.min(roads.length * 1.45, roads.length * 0.17 + demand) / (1 + 0.07 * lines)),
  )
  const pick = (ls: Cell[], i: number, s: number) => ls[Math.floor(hash(i, s, c.seed) * ls.length)]
  let unreachable = 0
  for (let i = 0; i < count; i++) {
    const truck = !!(plants.length && shops.length && i % 7 === 2)
    const local = i % 6 === 0 && !truck
    let a = pick(local ? roads : truck ? plants : homes, i, 14) ?? pick(roads, i, 24)
    let b = pick(local ? roads : truck ? shops : work, i, 21) ?? pick(roads, i, 28)
    if (!truck && i % 2) [a, b] = [b, a]
    let { points, lanes } = find(a, b, null, undefined, true)
    if (points.length < 2) {
      if (key(a) !== key(b)) unreachable++
      if (!local && homes.length && work.length) continue
      const r = roads[i % roads.length]
      points = [r, ...exits(c, r).slice(0, 1)]
    }
    if (points.length < 2) continue
    routes.push({
      mode: truck ? 'truck' : 'car',
      points,
      lanes,
      personal: !truck && !local && i % 3 === 1 && !!homes.length && !!work.length,
    })
    for (const n of points) {
      const k = tileKey(n)
      flow[k] = (flow[k] ?? 0) + 1
    }
  }
  // Include local trips through new interchanges even before a district has housing.
  for (const [id, p] of projects(c)) {
    if (routes.length >= 512) break
    const { paths } = layout(p.design)
    for (const path of paths) {
      if (routes.length >= 512) break
      const points = path.map((v, i) => (i === 0 || i === path.length - 1 ? v : { ...v, project: id }))
      routes.push({ mode: 'car', points })
    }
  }
  const intersections = roads.filter((r) => junction(c, r))
  const result = { flow, routes, jam: 0, lines, intersections, unreachable }
  routers.set(result, find)
  return result
}
