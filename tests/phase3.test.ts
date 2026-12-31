import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createCity,
  hubCity,
  layout,
  quote,
  apply,
  network,
  mobility,
  valid,
  dist,
  key,
  route,
  markets,
  metres,
  type City,
  type Cell,
  type Design,
  type Network,
} from '@metro/simulation'
import { drive } from '../packages/renderer/src/express'
const origin = { x: 0, z: 0 }
const curve: Design = {
  type: 'curve',
  at: { x: -5, z: 0 },
  end: { x: 5, z: 0 },
  bend: { x: 0, z: -4 },
  elevated: false,
}
const clover: Design = { type: 'clover', at: origin }
function city() {
  return createCity('跨线测试', 0)
}
function build(c: City, d: Design) {
  const q = apply(c, d)
  assert.equal(q.error, '')
  assert.ok(valid(c))
  return q
}
function straight(c: City, at: Cell, end: Cell) {
  assert.equal(apply(c, { type: 'build', kind: 'road', mode: 'highway', at, end }).error, '')
}
test('free control point defines a continuous two-way road and connects labor markets', () => {
  const c = city()
  const q = build(c, curve)
  assert.equal(c.cash, 80000 - q.cost)
  const path = route(c, curve.at, curve.end)
  assert.ok(path.some((p) => p.z < -1.9 && !Number.isInteger(p.x)))
  assert.deepEqual(route(c, curve.end, curve.at).reverse(), path)
  for (const [kind, x] of [
    ['home', -6],
    ['shop', 6],
  ] as const) {
    assert.equal(apply(c, { type: 'build', kind, at: { x, z: 0 } }).error, '')
  }
  assert.equal(markets(c).zone['-6,0'], markets(c).zone['6,0'])
  assert.ok(apply(c, { type: 'remove', at: curve.at }).error)
  const at = { x: 0, z: -2 }
  assert.equal(apply(c, { type: 'regulate', at, limit: 30 }).error, '')
  assert.ok(valid(JSON.parse(JSON.stringify(c))))
  assert.ok(
    Object.values(c.lots)
      .filter((l) => l.part)
      .every((l) => l.limit === 30),
  )
  assert.equal(apply(c, { type: 'remove', at }).error, '')
  assert.equal(route(c, curve.end, curve.at).length, 0)
  assert.notEqual(markets(c).zone['-6,0'], markets(c).zone['6,0'])
  assert.ok(valid(c))
})
test('grade separated viaduct crosses a local road without creating an intersection', () => {
  const c = city(),
    a = { x: 0, z: -6 },
    b = { x: 0, z: 4 }
  straight(c, a, b)
  const before = structuredClone(c.lots)
  assert.ok(quote(c, curve).error)
  const q = build(c, { ...curve, elevated: true })
  assert.ok(route(c, curve.at, curve.end).some((p) => (p.rise ?? 0) > 0.4))
  assert.equal(route(c, a, b).length, 11)
  assert.equal(route(c, a, curve.at).length, 0)
  assert.ok(apply(c, { type: 'remove', at: { x: 0, z: -2 } }).error)
  apply(c, { type: 'remove', at: q.cells.find((p) => c.lots[key(p)].part)! })
  for (const [k, l] of Object.entries(before)) assert.deepEqual(c.lots[k], l)
  assert.ok(valid(c))
})
test('tight turns, occupied lots, low clearance and unaffordable projects fail atomically', () => {
  const c = city()
  straight(c, { x: -4, z: -4 }, { x: -4, z: 3 })
  const before = structuredClone(c)
  for (const d of [
    { ...curve, elevated: true },
    { ...curve, bend: { x: 10, z: 0 } },
    clover,
    { ...clover, at: { x: 96, z: 2 } },
  ]) {
    assert.ok(apply(c, d).error)
    assert.deepEqual(c, before)
  }
  const blank = city()
  blank.cash = 100
  assert.ok(apply(blank, clover).error)
  assert.equal(Object.keys(blank.lots).length, 0)
})
test('four approaches support all 12 movements with continuous lane centers and deck height', () => {
  const c = city()
  build(c, clover)
  const { ports, strips } = layout(clover)
  assert.equal(strips.filter((s) => s.ramp).length, 8)
  let turns = 0
  for (const a of ports)
    for (const b of ports) {
      if (a === b) continue
      const p = route(c, a, b)
      assert.ok(p.length >= 13)
      assert.equal(
        p.some((v) => v.ramp),
        dist(a, b) < 13,
      )
      if (p.some((v) => v.ramp)) turns++
      for (let i = 1; i < p.length; i++) assert.ok(dist(p[i - 1], p[i]) <= 1.01)
      let prev = drive(p, 0, 0.239)
      for (let t = 0.05; t < p.length - 1; t += 0.05) {
        const v = drive(p, t, 0.239)
        assert.ok(dist(prev, v) < 0.09 && Math.abs(prev.rise - v.rise) < 0.025)
        assert.ok(Number.isFinite(v.angle))
        prev = v
      }
    }
  assert.equal(turns, 8)
  assert.equal(network(c).intersections.length, 0)
})
test('clover retrofit preserves original crossings on demolition and rejects damaged saves', () => {
  const c = city()
  straight(c, { x: -7, z: 0 }, { x: 7, z: 0 })
  straight(c, { x: 0, z: -7 }, { x: 0, z: 7 })
  const original = structuredClone(c.lots)
  build(c, clover)
  const broken = structuredClone(c)
  delete broken.lots['0,0']
  assert.equal(valid(broken), false)
  assert.equal(apply(c, { type: 'remove', at: origin }).error, '')
  assert.deepEqual(c.lots, original)
  assert.ok(valid(c))
})
test('lane change waits for the adjacent vehicle, then uses both lanes during the maneuver', () => {
  const c = city(),
    a = { x: -16, z: 0 },
    b = { x: 4, z: 0 }
  straight(c, a, b)
  const points = route(c, a, b)
  const fixture: Network = {
    ...network(c),
    routes: ['car', 'truck', 'car'].map((_, i) => ({ mode: i === 1 ? 'truck' : 'car', points })),
  }
  const m = mobility(c, fixture),
    [driver, leader, beside] = m.state().cars
  for (const [i, v] of [driver, leader, beside].entries()) {
    v.pos = [2.2, 2.65, 2.19][i]
    v.speed = [0.31, 0.12, 0.32][i]
    v.lane = v.blend = i === 2 ? 1 : 0
    v.cooldown = i ? 3 : 0
    v.rest = 0
  }
  m.advance(0.05)
  assert.equal(driver.lane, 0)
  beside.pos = 7
  m.advance(0.05)
  assert.equal(driver.lane, 1)
  assert.ok(driver.blend > 0 && driver.blend < 1)
  for (let i = 0; i < 30; i++) m.advance(0.05)
  assert.equal(driver.blend, 1)
})
test('late ramp exit waits for an available outer lane and finishes the lane change first', () => {
  const c = city()
  build(c, clover)
  const [left, top, right] = layout(clover).ports
  const net = network(c)
  net.routes = [top, right].map((end) => ({ mode: 'car', points: route(c, left, end) }))
  const m = mobility(c, net),
    [turn, blocker] = m.state().cars
  const i = turn.segments.findIndex((s) => s.ramp) - 1
  Object.assign(turn, { pos: i + 0.82, speed: 0.38, lane: 1, blend: 1, rest: 0 })
  Object.assign(blocker, { pos: i + 0.82, speed: 0.3, lane: 0, blend: 0, rest: 0 })
  m.advance(0.05)
  assert.equal(turn.lane, 1)
  for (let k = 0; k < 120; k++) {
    m.advance(0.05)
    if (turn.pos > i + 1) assert.equal(turn.blend, 0)
  }
  assert.ok(turn.pos > i + 1)
})
test('hub traffic respects lane spacing and ramp limits, dispatches parallel movements and keeps flowing', () => {
  const c = hubCity()
  const m = mobility(c, network(c))
  let ramp = 0,
    mid = 0
  for (let t = 0; t < 3600; t++) {
    m.advance(0.05)
    if (t === 1800) mid = m.report().completed
    if (t % 3) continue
    for (const a of m.state().cars) {
      if (a.rest) continue
      const s = a.segments[Math.floor(a.pos)]
      if (s.ramp) {
        ramp++
        assert.ok(a.speed * metres * 3.6 < 40.001)
      }
      for (const b of s.queue) {
        if (
          a === b ||
          b.rest ||
          (b.segments[Math.floor(b.pos)] !== s && b.segments[Math.floor(b.pos)].lane !== s.lane)
        )
          continue
        if (!s.ramp && Math.abs(a.blend - b.blend) > 0.6) continue
        assert.ok(Math.abs((a.pos % 1) - (b.pos % 1)) * s.length >= (a.length + b.length) * 0.5)
      }
    }
  }
  const r = m.report()
  assert.ok(mid > 100 && r.completed > mid + 50 && r.parallel > 10 && r.changes > 100 && ramp > 50)
})
