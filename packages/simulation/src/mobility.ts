import { residents, type ResidentState } from './residents'
import { detour } from './detour'
import { planner } from './network'
import { allows } from './timing'
import { tileKey, dist } from './alignments'
import { hash, key, type Cell } from './world'
import { speedLimit, type Network, type Route } from './network'
import type { City, Lot } from './index'

export const metres = 32
export type TrafficReport = {
  residents: ReturnType<ReturnType<typeof residents>['report']>
  watched?: ReturnType<ReturnType<typeof residents>['inspect']>
  rerouted: number
  changes: number
  onRamp: number
  inner: number
  parallel: number
  active: number
  queued: number
  completed: number
  meanSpeed: number
  freight: number
  load: Record<string, number>
  waiting: Record<string, number>
  jam: number
  time: number
  blocked: number
}
export type Motion = {
  walkers?: ReturnType<ReturnType<typeof residents>['walkers']>
  paths?: { id: number; points: Route['points'] }[]
  time: number
  positions: Float32Array
  offsets: Float32Array
  report?: TrafficReport
}
type Segment = {
  merge?: Car[]
  lane: string
  limit: number
  stop?: Lot
  axis: number
  length: number
  ramp: boolean
  preferred?: number
  turn: number
  queue: Car[]
}
export function roadTrips(net: Network) {
  return net.routes.filter((r) => r.mode !== 'rail' && r.mode !== 'metro')
}
const axis = (a: Cell, b: Cell) => Number(Math.abs(b.z - a.z) > Math.abs(b.x - a.x))
function trip(c: City, r: Route, id: number, junctions: Map<string, Lot>) {
  const p = r.points
  const length = r.mode === 'car' ? 0.156 : r.mode === 'truck' ? 0.285 : 0.335
  const segments: Segment[] = p.slice(1).map((b, i) => {
    const a = p[i],
      l = c.lots[key(a)],
      n = p[i + 2]
    const project = a.project ?? b.project
    const ramp = !!(a.ramp || b.ramp)
    const limit = project ? (c.projects![project].limit ?? 90) : speedLimit(l)
    const cross = n ? (b.x - a.x) * (n.z - b.z) - (b.z - a.z) * (n.x - b.x) : 0
    return {
      preferred: r.lanes?.[i],
      lane: key(a) + '>' + key(b),
      axis: axis(a, b),
      stop: b.project ? undefined : junctions.get(key(b)),
      length: dist(a, b),
      ramp,
      queue: [],
      turn: Math.abs(cross) > 0.45 && !b.project ? Math.sign(cross) : 0,
      limit:
        Math.min(
          limit,
          ramp ? (a.cap ?? b.cap ?? 40) : 100,
          r.mode === 'truck' ? 65 : r.mode === 'bus' ? 55 : 100,
        ) /
        3.6 /
        metres,
    }
  })
  const lane = segments[0].preferred ?? Number(!segments[0].ramp && r.mode === 'car' && id % 2 === 1)
  return {
    id,
    personal: !!r.personal,
    citizen: -1,
    rethink: 0,
    lane,
    blend: lane,
    cooldown: 0,
    straight: -1,
    length,
    p,
    segments,
    mode: r.mode,
    pos: 0,
    speed: 0,
    wait: 0,
    rest: 0,
    held: '',
    release: 0,
  }
}
type Car = ReturnType<typeof trip>
export type FleetState = {
  time: number
  completed: number
  changes: number
  parallel: number
  cars: Car[]
  population: ResidentState
  originTick: number
  topology: string
  rerouted: number
  pressure: Record<string, number>
}
export function mobility(c: City, net: Network, resume?: FleetState) {
  const junctions = new Map(net.intersections.map((l) => [key(l), l]))
  const population = residents(c, resume?.population),
    find = planner(c, net)
  // Retiming changes costs, not the physical path of an active trip.
  const topology =
    JSON.stringify(c.projects ?? {}) +
    Object.values(c.lots)
      .filter((l) => l.kind === 'road')
      .map((l) => key(l) + (l.mode ?? '') + l.dir + l.limit)
      .join('|')
  const reuse = resume?.topology === topology && population.restored
  const paths = new Map<number, Route['points']>()
  const cars = roadTrips(net).map((r, i) => {
    const old = reuse ? resume?.cars[i] : undefined
    if (old && old.personal === !!r.personal && old.mode === r.mode) {
      if (old.p.length !== r.points.length || old.p.some((p, j) => key(p) !== key(r.points[j])))
        paths.set(i, old.p)
      return trip(
        c,
        { ...r, points: old.p, lanes: old.segments.map((s) => s.preferred!) },
        i,
        junctions,
      )
    }
    return trip(c, r, i, junctions)
  })
  const fleet = cars.filter((a) => a.personal)
  let rerouted = resume?.rerouted ?? 0,
    pressure = resume?.pressure ?? {}
  const originTick = resume?.originTick ?? c.tick
  const clock = resume?.time ?? 0
  let lastSecond = Math.floor(clock + 1e-5) - Number(!resume)
  let time = resume?.time ?? 0,
    completed = resume?.completed ?? 0
  let changes = resume?.changes ?? 0,
    parallel = resume?.parallel ?? 0
  const owners = new Map<string, Set<Car>>()
  const lanes = new Map<string, Car[]>()
  const queues: Car[][] = []
  function laneQueue(k: string) {
    let q = lanes.get(k)
    if (!q) {
      q = []
      lanes.set(k, q)
    }
    return q
  }
  function bind(a: Car) {
    for (const s of a.segments) s.queue = laneQueue(s.lane)
    for (const [i, s] of a.segments.entries()) {
      const next = a.segments[i + 1]
      if (!s.ramp || !next || next.ramp) continue
      const b = a.p[i + 1],
        n = a.p[i + 2]
      s.merge = laneQueue(key({ x: 2 * b.x - n.x, z: 2 * b.z - n.z }) + '>' + key(b))
    }
  }
  for (const car of cars) bind(car)
  function replace(a: Car, r: Route) {
    const fresh = trip(c, r, a.id, junctions)
    a.p = fresh.p
    a.segments = fresh.segments
    bind(a)
    paths.set(a.id, a.p)
  }
  function dispatch(a: Car, id: number, from: Cell, to: Cell) {
    const plan = find(from, to, pressure)
    if (plan.points.length < 2) return false
    replace(a, { ...plan, mode: 'car' })
    a.pos = a.wait = a.speed = a.cooldown = 0
    a.citizen = id
    a.rest = 0.05
    return true
  }
  function depart() {
    for (const a of fleet)
      if (a.citizen >= population.count()) {
        if (a.held) release(a)
        population.phase[a.citizen] = 0
        a.rest = Infinity
        a.citizen = -1
      }
    for (const a of fleet)
      if (a.citizen >= 0 && population.phase[a.citizen] === 6 && time >= population.due[a.citizen]) {
        if (dispatch(a, a.citizen, a.p.at(-1)!, a.p[0])) population.phase[a.citizen] = 5
        else {
          population.phase[a.citizen] = 2
          a.citizen = -1
        }
      }
    const available = fleet.filter((a) => a.citizen < 0)
    population.update(time, (originTick + lastSecond) % 24, (i, from, to) => {
      const a = available.pop()
      return !!a && dispatch(a, i, from, to)
    })
  }
  function monitor() {
    const measured: Record<string, number> = {}
    for (const a of cars) {
      if (a.rest) continue
      const i = Math.floor(a.pos)
      const k = tileKey(a.p[a.segments[i].stop ? i + 1 : i])
      measured[k] = (measured[k] ?? 0) + (a.wait > 0.6 ? Math.min(28, 6 + a.wait * 2) : 1)
    }
    for (const k in pressure) if (pressure[k] > 2) measured[k] = (measured[k] ?? 0) + pressure[k] * 0.52
    pressure = measured
    // Bound route work per simulated second; rotate priority among drivers.
    for (let t = 0; t < Math.min(cars.length, 48); t++) {
      const a = cars[(lastSecond * 48 + t) % cars.length]
      if (
        a.mode === 'bus' ||
        a.held ||
        a.rest ||
        a.rethink > time ||
        a.blend !== a.lane ||
        a.pos % 1 > 0.48
      )
        continue
      const i = Math.floor(a.pos)
      const plan = detour(find, a.p, i, a.lane, pressure)
      if (!plan) continue
      replace(a, {
        mode: a.mode,
        points: [...a.p.slice(0, i), ...plan.points],
        lanes: [...a.segments.slice(0, i).map((s) => s.preferred ?? 0), ...plan.lanes],
      })
      a.rethink = time + 15
      rerouted++
    }
  }
  function register(a: Car) {
    const q = a.segments[Math.floor(a.pos)].queue
    if (!q.length) queues.push(q)
    q.push(a)
  }
  function reserve(a: Car, k: string) {
    if (!owners.has(k)) owners.set(k, new Set())
    owners.get(k)!.add(a)
    a.held = k
  }
  function release(a: Car) {
    owners.get(a.held)?.delete(a)
    a.held = ''
    a.straight = -1
  }
  // A moving vehicle occupies both lanes until its rear has cleared the divider.
  function gapAt(a: Car, index: number, lane: number, back = false) {
    const s = a.segments[index]
    if (!s) return Infinity
    const i = Math.floor(a.pos),
      here = a.segments[i]
    let gap = Infinity
    for (const b of s.queue) {
      if (b === a || b.rest || b.segments[Math.floor(b.pos)].queue !== s.queue) continue
      if (!s.ramp && lane !== b.lane && b.blend === b.lane) continue
      const d =
        (b.pos % 1) * s.length -
        (a.pos % 1) * here.length +
        (index === i ? 0 : index > i ? here.length : -s.length)
      if (back ? d < 0 : d >= 0)
        gap = Math.min(
          gap,
          Math.abs(d) - (a.length + b.length) * 0.5 - 0.056 - (back ? b.speed * 0.48 : 0),
        )
    }
    return gap
  }
  function ahead(a: Car, i: number, lane = a.lane) {
    return Math.min(gapAt(a, i, lane), gapAt(a, i + 1, lane))
  }
  function turnLane(s?: Segment) {
    return s?.ramp ? 0 : s?.stop && s.turn ? (s.turn > 0 ? 0 : 1) : undefined
  }
  function change(a: Car, i: number, gap: number) {
    const s = a.segments[i],
      next = a.segments[i + 1]
    if (s.ramp || a.held || !next || a.blend !== a.lane) return
    const other = 1 - a.lane
    const following = a.segments[i + 2]
    // First satisfy the nearest junction, then consider its exit ramp.
    // A single-lane approach can turn either way without switching lanes.
    const mandatory = turnLane(s) ?? turnLane(next) ?? turnLane(following) ?? -1
    const prepare = mandatory >= 0 ? mandatory : (s.preferred ?? -1)
    if (mandatory < 0 && (a.cooldown > 0 || s.stop || (prepare === a.lane && gap > 0.22))) return
    if (mandatory === a.lane) return
    const pass = gap < 0.24 + a.speed * 0.8
    if (prepare < 0 && !pass && (!a.lane || a.speed < 0.12)) return
    const available = ahead(a, i, other)
    if (
      available < 0.12 + a.speed * 0.6 ||
      Math.min(gapAt(a, i, other, true), gapAt(a, i - 1, other, true)) < 0.085
    )
      return
    if (mandatory < 0 && (pass ? available < gap + 0.22 : available < 1.15)) return
    a.lane = other
    a.cooldown = 3.5
    changes++
  }
  const retained = new Set<number>()
  // Keep vehicles whose directed itinerary and lane survive a local edit.
  for (const a of cars) {
    const old = resume?.cars[a.id]
    if (
      !old ||
      old.personal !== a.personal ||
      (a.personal && !reuse) ||
      old.mode !== a.mode ||
      old.segments.length !== a.segments.length ||
      old.segments.some((s, i) => s.lane !== a.segments[i].lane)
    )
      continue
    const { pos, speed, wait, rest, held, release, lane, blend, cooldown, straight } = old
    Object.assign(a, { pos, speed, wait, rest, held, release, lane, blend, cooldown, straight })
    a.rethink = old.rethink
    a.citizen = old.citizen
    if (held) reserve(a, held)
    if (!rest) register(a)
    retained.add(a.id)
  }
  for (const a of cars) {
    if (retained.has(a.id)) continue
    if (a.personal) {
      a.rest = Infinity
      continue
    }
    const index = Math.floor(hash(a.id, 13) * a.segments.length)
    a.pos = index + 0.09 + hash(a.id, 89) * 0.28
    a.lane = a.blend = a.segments[index].preferred ?? a.lane
    if (a.segments[index].ramp || a.segments[index + 1]?.ramp) a.lane = a.blend = 0
    if (
      a.segments[index].queue.some((b) => b.lane === a.lane || b.lane !== b.blend) ||
      (a.segments[index].stop && a.pos % 1 > 0.29)
    ) {
      a.rest = 0.4 + hash(a.id, 15) * 3
      a.pos = 0
      continue
    }
    register(a)
  }
  if (resume && !reuse)
    for (let i = 0; i < population.phase.length; i++) {
      if (population.phase[i] === 4 || population.phase[i] === 5 || population.phase[i] === 6)
        population.phase[i] = 0
    }
  // Run at a deterministic 20 Hz. Each lane has physical headway. A junction
  // remains reserved until the tail clears, even if its phase has changed.
  function advance(dt: number) {
    time += dt
    const second = Math.floor(time + 1e-5)
    if (second > lastSecond) {
      lastSecond = second
      monitor()
      depart()
    }
    for (const queue of queues) queue.length = 0
    queues.length = 0
    for (const a of cars) if (!a.rest) register(a)
    for (const a of cars) {
      if (a.rest) {
        a.rest = Math.max(0, a.rest - dt)
        if (a.rest) continue
        a.lane = a.blend = a.segments[0].preferred ?? (a.segments[0].ramp ? 0 : a.lane)
        if (ahead(a, 0) < 0.11) {
          a.rest = 0.25
          continue
        }
        register(a)
      }
      const i = Math.floor(a.pos),
        s = a.segments[i],
        next = a.segments[i + 1]
      if (a.held && a.pos >= a.release) release(a)
      const remain = (1 - (a.pos % 1)) * s.length
      a.cooldown = Math.max(0, a.cooldown - dt)
      let gap = ahead(a, i)
      change(a, i, gap)
      if (a.blend !== a.lane) {
        gap = Math.min(gap, ahead(a, i, 0), ahead(a, i, 1))
        a.blend += Math.sign(a.lane - a.blend) * Math.min(dt / 1.25, Math.abs(a.lane - a.blend))
      }
      // Reserve a compatible approach before entering the last link, leaving
      // turning queues at the stop line free to discharge on their green.
      if (
        !s.stop &&
        next?.stop &&
        next.turn &&
        next.preferred !== undefined &&
        a.blend !== turnLane(next)
      )
        gap = Math.min(gap, remain - (a.lane ? 0.58 : 0.15))
      if (next?.ramp && !s.ramp && a.blend > 0 && !(s.stop && s.turn < 0))
        gap = Math.min(gap, remain - 0.16)
      let desired = s.limit
      if (next) desired = Math.min(desired, Math.sqrt(next.limit ** 2 + 0.36 * remain))
      const after = a.segments[i + 2]
      if (after)
        desired = Math.min(desired, Math.sqrt(after.limit ** 2 + 0.36 * (remain + next.length)))
      if (s.turn && remain < 0.62) desired = Math.min(desired, 0.205)
      // Meter a merge when a through vehicle is approaching the same exit.
      if (s.ramp && next && !next.ramp) {
        const through = s.merge
        if (
          through?.some(
            (b) =>
              !b.rest &&
              b.segments[Math.floor(b.pos)].queue === through &&
              (!b.lane || b.blend < 1) &&
              b.pos % 1 > 0.43,
          )
        )
          gap = Math.min(gap, remain - 0.23)
      }
      if (s.stop && remain < 0.94) {
        const k = key(s.stop)
        if (a.held !== k) {
          const green = allows(s.stop, time, s.axis, s.turn)
          const others = owners.get(k)
          const straight = next && !s.turn && next.axis === s.axis ? s.axis : -1
          const clear =
            !others?.size || (straight >= 0 && Array.from(others).every((b) => b.straight === straight))
          const ready =
            (s.ramp || !s.turn || s.preferred === undefined || a.blend === (s.turn > 0 ? 0 : 1)) &&
            a.lane === a.blend
          const exitLane =
            next?.ramp || next?.preferred !== undefined ? (turnLane(next) ?? a.lane) : a.lane
          const clearExit =
            exitLane === a.lane ||
            (ahead(a, i, exitLane) > remain + 0.32 && gapAt(a, i, exitLane, true) > 0.09)
          const canEnter = ready && clearExit && green && clear && !a.held && gap > remain + 0.32
          if (canEnter && remain <= 0.63) {
            if (others?.size) parallel++
            a.straight = straight
            if (exitLane !== a.lane) {
              a.lane = exitLane
              changes++
            }
            reserve(a, k)
            a.release = i + 1 + (next?.stop ? 0.31 : 0.34 + a.length / 2)
          } else if (!canEnter) gap = Math.min(gap, remain - 0.47 - a.length * 0.5)
        }
      }
      gap = Math.max(0, gap)
      desired = Math.min(desired, Math.sqrt(0.46 * gap), gap / dt)
      const accel = a.mode === 'car' ? 0.122 : 0.076
      a.speed = Math.min(
        gap / dt,
        s.limit,
        Math.max(a.speed - 0.24 * dt, Math.min(desired, a.speed + accel * dt)),
      )
      a.wait = a.speed < 0.025 ? a.wait + dt : 0
      a.pos += (a.speed * dt) / s.length
      if (next && a.pos >= i + 1) {
        a.speed = Math.min(a.speed, next.limit)
        a.pos = i + 1 + ((a.pos - i - 1) * s.length) / next.length
      }
      if (Math.floor(a.pos) !== i && a.pos < a.segments.length) register(a)
      if (a.pos >= a.segments.length) {
        if (a.held) release(a)
        a.pos = 0
        a.speed = 0
        a.wait = 0
        completed++
        if (a.personal) {
          const returning = population.phase[a.citizen] === 5
          population.arrive(a.citizen, time, returning, true)
          if (returning) a.citizen = -1
          a.rest = Infinity
          continue
        }
        const hour = c.tick % 24
        const peak = (hour >= 7 && hour <= 9) || (hour >= 16 && hour <= 19)
        a.rest = a.mode === 'bus' ? 2.5 : (peak ? 0.5 : hour < 6 ? 10 : 3) + hash(a.id, completed) * 2
      }
    }
  }
  let watched = -1
  function report(): TrafficReport {
    let inner = 0,
      onRamp = 0,
      active = 0,
      queued = 0,
      total = 0,
      freight = 0
    const load: Record<string, number> = {},
      waiting: Record<string, number> = {}
    for (const a of cars) {
      if (a.rest) continue
      active++
      total += a.speed
      if (a.mode === 'truck') freight++
      const i = Math.floor(a.pos),
        k = tileKey(a.p[i])
      if (a.lane) inner++
      if (a.segments[i].ramp) onRamp++
      load[k] = (load[k] ?? 0) + 1
      if (a.wait > 0.45) {
        queued++
        const at = a.segments[i].stop ? key(a.p[i + 1]) : k
        waiting[at] = (waiting[at] ?? 0) + 1
        load[at] = (load[at] ?? 0) + 2
      }
    }
    return {
      time,
      residents: population.report(),
      rerouted,
      watched:
        watched < 0
          ? undefined
          : population.inspect(
              watched,
              time,
              fleet.find((a) => a.citizen === watched),
            ),
      changes,
      inner,
      onRamp,
      parallel,
      active,
      completed,
      queued,
      freight,
      load,
      waiting,
      meanSpeed: Math.round((total * metres * 3.6) / Math.max(1, active)),
      jam: Math.round((100 * queued) / Math.max(1, active)),
      blocked: net.unreachable,
    }
  }
  function sample(detail = false): Motion {
    const offsets = new Float32Array(cars.length)
    const positions = new Float32Array(cars.length * 2)
    for (const a of cars) {
      offsets[a.id] = 0.239 - 0.131 * a.blend * a.blend * (3 - 2 * a.blend)
      positions[2 * a.id] = a.rest ? -1 : a.pos
      positions[2 * a.id + 1] = a.speed
    }
    const patch = [...paths].sort((a, b) => a[0] - b[0]).map(([id, points]) => ({ id, points }))
    paths.clear()
    return {
      time,
      offsets,
      positions,
      walkers: detail ? population.walkers(Math.min(600, cars.length * 2), watched) : undefined,
      paths: patch.length ? patch : undefined,
      report: detail ? report() : undefined,
    }
  }
  return {
    advance,
    watch: (index: number) => {
      watched = index
    },
    sample,
    report,
    state: (): FleetState => ({
      time,
      completed,
      changes,
      parallel,
      cars,
      population: population.state(),
      rerouted,
      pressure,
      topology,
      originTick,
    }),
  }
}
