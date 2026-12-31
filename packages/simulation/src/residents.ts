import { key, hash, neighbors, type Cell } from './world'
import { units } from './economy'
import type { City, Lot } from './index'
import { roadAt } from './network'

type Step = Cell & { d: number; prev?: Step }
type Place = { end?: Step; building: Lot; gate: Cell; distance: number }
type Block = { home: Place; stops: Place[] }
export type ResidentState = { phase: Uint8Array; due: Float64Array; completed: number; street: string }
// Each bed has a stable index. Distribute occupants over buildings before
// filling the next floor. Nearby destinations share a sidewalk distance tree.
export function residents(city: City, previous?: ResidentState) {
  const lots = Object.values(city.lots),
    destinations = new Map<string, Place[]>()
  const blocks: Block[] = []
  const street = lots
    .filter(
      (l) =>
        l.kind === 'road' ||
        l.kind === 'home' ||
        l.kind === 'office' ||
        l.kind === 'plant' ||
        l.kind === 'shop' ||
        l.kind === 'school' ||
        (l.kind === 'park' && neighbors(l).some((p) => roadAt(city, p))),
    )
    .map((l) => key(l) + l.kind + (l.kind === 'home' ? l.level : '') + (l.part ?? ''))
    .join('|')
  for (const l of lots) {
    if (!['shop', 'plant', 'office', 'home', 'school', 'park'].includes(l.kind)) continue
    const gate = neighbors(l).find((n) => roadAt(city, n))
    if (!gate) continue
    const place = { building: l, gate, distance: 0 }
    if (l.kind === 'home') blocks.push({ home: place, stops: [] })
    else {
      const k = key(gate)
      if (!destinations.has(k)) destinations.set(k, [])
      destinations.get(k)!.push(place)
    }
  }
  const cache = new Map<string, Place[]>()
  for (const block of blocks) {
    const g = block.home.gate,
      id = key(g)
    if (cache.has(id)) {
      block.stops = cache.get(id)!
      continue
    }
    const seen = new Set([id]),
      queue: Step[] = [{ ...g, d: 0 }]
    for (let i = 0; i < queue.length && block.stops.length < 28; i++) {
      const v = queue[i]
      for (const item of destinations.get(key(v)) ?? [])
        block.stops.push({ ...item, distance: v.d, end: v })
      if (v.d >= 24) continue
      for (const n of neighbors(v))
        if (!seen.has(key(n)) && roadAt(city, n)) {
          seen.add(key(n))
          queue.push({ ...n, d: v.d + 1, prev: v })
        }
    }
    cache.set(id, block.stops)
  }
  const beds: Block[] = []
  for (let i = 0; i < 7; i++) for (const b of blocks) if (units(b.home.building) > i) beds.push(b)
  const size = beds.length * 32
  const restored = previous?.street === street && previous.phase.length === size
  const phase = restored ? previous.phase.slice() : new Uint8Array(size)
  const due = restored ? previous.due.slice() : new Float64Array(size)
  const target = new Uint8Array(size),
    shift = new Uint8Array(size),
    duration = new Uint8Array(size)
  let completed = previous?.completed ?? 0
  const block = (i: number) => beds[i % beds.length]
  const stop = (i: number) => block(i).stops[target[i]]
  const count = () => Math.min(city.pop, size)
  for (let i = 0; i < size; i++) {
    const list = block(i).stops
    const role = hash(i, 51, city.seed)
    shift[i] = (role < 0.52 ? 6 : 9) + Math.floor(hash(i, 61) * 6)
    const pick = Math.floor(hash(i, 44, city.seed) * list.length)
    target[i] = pick
    for (let j = 0; j < list.length; j++) {
      const k = (pick + j) % list.length,
        kind = list[k].building.kind
      if (
        role < 0.52
          ? ['plant', 'office', 'shop'].includes(kind)
          : role < 0.68
            ? kind === 'school'
            : kind === 'shop' || kind === 'park'
      ) {
        target[i] = k
        break
      }
    }
    duration[i] = Math.ceil((1 + (stop(i)?.distance ?? 0)) * (1.1 + hash(i, 32) * 0.6))
  }
  // 0 home, 1 walking out, 2 at destination, 3 walking back,
  // 4 driving out, 5 driving back, 6 parked at destination.
  function arrive(i: number, now: number, returning: boolean, car: boolean) {
    phase[i] = returning ? 0 : car ? 6 : 2
    due[i] = now + (returning ? 6 : 2) + Math.floor(hash(i, 36) * (returning ? 7 : 6))
    completed++
  }
  function update(now: number, hour: number, send: (id: number, a: Cell, b: Cell) => boolean) {
    let available = true
    const n = count()
    const first = (Math.floor(now / 24) * 251) % Math.max(n, 1)
    for (let j = 0; j < n; j++) {
      const i = j + first < n ? j + first : j + first - n
      const state = phase[i]
      if (due[i] > now || state >= 4) continue
      if (state === 1 || state === 3) {
        arrive(i, now, state === 3, false)
        continue
      }
      if (!state && hour !== shift[i]) continue
      const place = stop(i)
      if (!place) continue
      const distance = place.distance
      if (!state && available && distance >= 4 && hash(i, 91) < 0.22) {
        available = send(i, block(i).home.gate, place.gate)
        if (available) {
          phase[i] = 4
          continue
        }
      }
      phase[i] = state === 2 ? 3 : 1
      due[i] = now + duration[i]
    }
  }
  function describe(i: number) {
    const place = stop(i)
    return {
      id: i + 1,
      home: key(block(i).home.building),
      destination: place ? key(place.building) : '—',
      kind: place?.building.kind,
      state: phase[i],
      distance: (place?.distance ?? 0) * 32,
    }
  }
  // Unwind the shared sidewalk tree only for displayed journeys. The worker
  // emits one path per walk, not a position for every resident every frame.
  function footpath(i: number) {
    const place = stop(i)
    const path: Cell[] = [place.building]
    for (let p = place.end; p; p = p.prev) path.push({ x: p.x, z: p.z })
    path.push(block(i).home.building)
    return phase[i] === 1 ? path.reverse() : path
  }
  function walkers(limit: number, tracked: number) {
    const list: { id: number; start: number; end: number; points: Cell[] }[] = []
    const step = Math.max(1, Math.floor(size / Math.max(1, limit * 3)))
    const n = count()
    function put(i: number) {
      if (phase[i] !== 1 && phase[i] !== 3) return
      list.push({ id: i, start: due[i] - duration[i], end: due[i], points: footpath(i) })
    }
    if (tracked >= 0 && tracked < n && limit) put(tracked)
    for (let i = 0; i < n && list.length < limit; i += step) if (i !== tracked) put(i)
    return list
  }
  function inspect(i: number, now: number, car?: { p: Cell[]; pos: number; rest: number }) {
    if (i < 0 || i >= count()) return
    const info = describe(i)
    const home = block(i).home,
      place = stop(i)
    let path: Cell[] = [],
      at: Cell = home.building
    if (place) {
      if (phase[i] === 2 || phase[i] === 6) at = place.building
      if (phase[i] === 1 || phase[i] === 3) {
        path = footpath(i)
        const index = Math.max(0, Math.min(1, 1 - (due[i] - now) / duration[i])) * (path.length - 1)
        at = path[Math.floor(index)]
      } else if (car && phase[i] !== 6) {
        path = car.p
        at = path[Math.floor(car.pos)]
      }
    }
    return {
      ...info,
      at: { x: at.x, z: at.z },
      path: path.map((v) => ({ x: v.x, z: v.z, ...('rise' in v ? { rise: v.rise } : {}) })),
    }
  }
  function report() {
    let walking = 0,
      driving = 0,
      away = 0,
      isolated = 0
    const samples: ReturnType<typeof describe>[] = []
    for (let i = 0; i < count(); i++) {
      if (phase[i] === 4 || phase[i] === 5) {
        driving++
        if (samples.length < 8) samples.push(describe(i))
      } else if (phase[i] === 1 || phase[i] === 3) walking++
      else if (phase[i]) away++
      else if (!stop(i)) isolated++
    }
    for (let i = 0; i < count() && samples.length < 12; i++)
      if (phase[i] !== 4 && phase[i] !== 5) samples.push(describe(i))
    return { total: city.pop, housed: count(), driving, walking, away, isolated, completed, samples }
  }
  return {
    phase,
    due,
    inspect,
    walkers,
    update,
    arrive,
    report,
    restored,
    count,
    state: () => ({ phase, due, completed, street }),
  }
}
