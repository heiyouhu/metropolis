import { layout, projects, dist, type Waypoint } from './alignments'
import { key, type Cell } from './world'
import { throughTime, timing } from './timing'
import type { City, Lot } from './index'
import { exits, junction, speedLimit } from './network'

export type PathPlan = { points: Waypoint[]; lanes: number[]; cost: number }
type Leg = {
  from: number
  to: number
  points: Waypoint[]
  start: number
  end: number
  cost: number
  delay: number
  ramp: boolean
  load: number[]
}
function dir(a: Cell, b: Cell) {
  const x = b.x - a.x,
    z = b.z - a.z
  return Math.abs(x) >= Math.abs(z) ? (x > 0 ? 0 : 2) : z > 0 ? 1 : 3
}
function wait(l: Lot, axis: number, left = false) {
  if (l.control === 'yield') return 1
  const t = timing(l),
    { cycle, east } = t
  const green =
    (left && (axis === 0 ? t.leftEW : t.leftNS)) ||
    throughTime(t) * (axis === 0 ? east : 100 - east) * 0.01
  // Expected delay under uniform arrivals, in the same units as travel time.
  return Math.round(((cycle - green) ** 2 / (2 * cycle)) * 2.34)
}
// A state represents arrival via a particular directed edge AND lane.
// Outer lane 0 serves right turns and single-lane connectors, inner 1 serves left turns.
export function laneRouter(c: City, roads: Lot[]) {
  const ids = new Map(roads.map((r, i) => [key(r), i]))
  const keys = roads.map(key)
  const starts = roads.map(() => [] as number[])
  const legs: Leg[] = []
  const controlled = roads.map((l) => junction(c, l))
  function link(points: Waypoint[], limit: number) {
    const last = points.length - 1,
      from = ids.get(key(points[0]))!,
      to = ids.get(key(points[last]))!
    const start = dir(points[0], points[1]),
      end = dir(points[last - 1], points[last])
    const ramp = points.some((p) => p.ramp)
    let cost = 0
    for (let i = 1; i <= last; i++) {
      const a = points[i - 1],
        b = points[i]
      cost += (270 * dist(a, b)) / Math.min(limit, a.cap ?? 100, b.cap ?? 100)
    }
    starts[from].push(legs.length)
    legs.push({
      from,
      to,
      points,
      start,
      end,
      ramp,
      cost: Math.ceil(cost),
      delay: controlled[to] ? wait(roads[to], end % 2) : 0,
      load: [0, 0],
    })
  }
  for (const l of roads) for (const n of exits(c, l)) link([{ x: l.x, z: l.z }, n], speedLimit(l))
  for (const [id, p] of projects(c))
    for (const line of layout(p.design).paths) {
      link(
        line.map((v, i) => (i && i < line.length - 1 ? { ...v, project: id } : v)),
        p.limit ?? 90,
      )
    }
  // Minimum cost per Manhattan unit is admissible even on a diagonal shortcut.
  let scale = Infinity
  for (const leg of legs) {
    const a = roads[leg.from],
      b = roads[leg.to]
    scale = Math.min(scale, leg.cost / (Math.abs(a.x - b.x) + Math.abs(a.z - b.z)))
  }
  const count = legs.length * 2
  const edges = Array.from({ length: count }, () => [] as number[])
  for (const [i, incoming] of legs.entries()) {
    const at = roads[incoming.to]
    for (const j of starts[incoming.to]) {
      const out = legs[j]
      if (incoming.from === out.to) continue
      const turn = (out.start - incoming.end + 4) % 4
      if (at.mode === 'flyover' && turn !== 0) continue
      // Turning back into the same interchange via an external stub is not
      // a legal detour around a closed slip road.
      if (turn === 2 && (!at.ports || incoming.points.at(-2)?.project === out.points[1]?.project))
        continue
      for (let lane = 0; lane <= (incoming.ramp ? 0 : 1); lane++) {
        if (
          controlled[incoming.to] &&
          !incoming.ramp &&
          ((turn === 1 && lane === 1) || (turn === 3 && lane === 0))
        )
          continue
        const options = edges[2 * i + lane]
        for (let target = 0; target <= (out.ramp ? 0 : 1); target++) {
          // Lane changes take place on the outgoing link, after clearing the node.
          if (out.ramp && lane !== 0 && turn !== 3) continue
          const penalty = (lane === target ? 0 : 3) + (turn === 0 ? 0 : turn === 3 ? 4 : 2)
          const extra =
            turn === 3 && controlled[incoming.to] && at.timing
              ? wait(at, incoming.end % 2, true) - incoming.delay
              : 0
          options.push(2 * j + target, penalty + extra + incoming.delay)
        }
      }
    }
  }
  const scores = new Int32Array(count),
    parent = new Int32Array(count),
    stamp = new Int32Array(count)
  const estimates = new Int32Array(roads.length),
    marked = new Int32Array(roads.length)
  const buckets: number[][] = []
  const penaltyCache = new Uint8Array(roads.length)
  let run = 0
  const empty = (): PathPlan => ({ points: [], lanes: [], cost: Infinity })
  return (
    a: Cell,
    b: Cell,
    flow: Record<string, number> | null = null,
    initial?: number,
    assign = false,
    via?: Cell,
  ): PathPlan => {
    const source = ids.get(key(a)),
      dest = ids.get(key(b))
    if (source === undefined || dest === undefined) return empty()
    if (source === dest) return { points: [{ x: a.x, z: a.z }], lanes: [], cost: 0 }
    run++
    let last = 0,
      first = Infinity
    const used: number[] = []
    function enqueue(state: number, prev: number, g: number) {
      const leg = legs[state >> 1],
        lane = state & 1,
        to = leg.to
      // Both lanes and every possible approach share this node's live
      // congestion price for the duration of this one search.
      if (flow && marked[to] !== run)
        penaltyCache[to] = Math.min(15, Math.floor((flow[keys[to]] ?? 0) / 2))
      const demand = flow ? penaltyCache[to] : Math.min(10, leg.load[lane])
      g += leg.cost + demand
      if (stamp[state] === run && scores[state] <= g) return
      stamp[state] = run
      scores[state] = g
      parent[state] = prev
      if (marked[to] !== run) {
        marked[to] = run
        const dx = Math.abs(roads[to].x - b.x),
          dz = Math.abs(roads[to].z - b.z)
        estimates[to] = Math.floor(scale * (dx + dz))
      }
      const f = g + estimates[to]
      const list = (buckets[f] ??= [])
      if (!list.length) used.push(f)
      list.push(state)
      last = Math.max(last, f)
      first = Math.min(first, f)
    }
    for (const j of starts[source]) {
      if (via && key(legs[j].points[1]) !== key(via)) continue
      if (initial !== 1) enqueue(j * 2, -1, 0)
      if (initial !== 0 && !legs[j].ramp) enqueue(j * 2 + 1, -1, 0)
    }
    let goal = -1
    search: for (let f = first; f <= last; f++) {
      const list = buckets[f]
      if (!list?.length) continue
      while (list.length) {
        const state = list.pop()!,
          g = scores[state],
          leg = legs[state >> 1]
        if (g + estimates[leg.to] !== f) continue
        if (leg.to === dest) {
          goal = state
          break search
        }
        const options = edges[state]
        for (let i = 0; i < options.length; i += 2) enqueue(options[i], state, g + options[i + 1])
      }
    }
    for (const f of used) buckets[f].length = 0
    if (goal < 0) return empty()
    const points: Waypoint[] = [],
      lanes: number[] = []
    for (let s = goal; s !== -1; s = parent[s]) {
      const leg = legs[s >> 1],
        lane = s & 1
      if (assign) leg.load[lane]++
      for (let j = leg.points.length - 1; j > 0; j--) {
        points.push(leg.points[j])
        lanes.push(lane)
      }
    }
    points.push({ x: a.x, z: a.z, ...(roads[source].deck ? { rise: roads[source].deck! * 0.44 } : {}) })
    return { points: points.reverse(), lanes: lanes.reverse(), cost: scores[goal] }
  }
}
export function navigate(
  c: City,
  start: Cell,
  end: Cell,
  initial?: number,
  flow?: Record<string, number>,
) {
  return laneRouter(
    c,
    Object.values(c.lots).filter((l) => l.kind === 'road' && !l.part),
  )(start, end, flow ?? null, initial)
}
