import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  allows,
  apply,
  createCity,
  valid,
  network,
  navigate,
  route,
  mobility,
  regionCity,
  stackCity,
  key,
  validTiming,
  signalPhase,
  stats,
  type City,
  type Cell,
  type Edit,
  type Design,
} from '@metro/simulation'
import { detour } from '../packages/simulation/src/detour'
import { planner } from '../packages/simulation/src/network'
const p = (x: number, z: number) => ({ x, z })
const span = (
  at: Cell,
  end: Cell,
  from: number,
  to: number,
  single = false,
  bend = p((at.x + end.x) / 2, (at.z + end.z) / 2),
): Design => ({ type: 'curve', at, end, bend, elevated: true, span: { from, to, single } })
function build(c: City, e: Edit) {
  const q = apply(c, e)
  assert.equal(q.error, '', JSON.stringify(e) + ' ' + q.error)
  assert.ok(valid(c))
}
const road = (c: City, at: Cell, end: Cell) => build(c, { type: 'build', at, end, kind: 'road' })
test('free junction joins an upper deck to both approaches and one directional slip', () => {
  const c = createCity('立交', 0)
  build(c, span(p(-6, 0), p(0, 0), 0, 1))
  build(c, span(p(0, 0), p(5, 0), 1, 0))
  build(c, span(p(0, 0), p(0, 5), 1, 0, true, p(1, 2)))
  assert.equal(c.lots['0,0'].ports, 3)
  assert.equal(c.lots['0,0'].deck, 1)
  const trace = navigate(c, p(-6, 0), p(0, 5))
  assert.ok(trace.points.some((v) => v.ramp) && trace.points.some((v) => v.rise === 0.44))
  assert.equal(route(c, p(0, 5), p(-6, 0)).length, 0)
  const saved = JSON.parse(JSON.stringify(c))
  assert.ok(valid(saved))
  saved.lots['0,0'].deck = 2
  assert.ok(!valid(saved))
  build(c, { type: 'remove', at: p(0, 3) })
  assert.ok(!route(c, p(-6, 0), p(0, 5)).length)
  build(c, { type: 'remove', at: p(2, 0) })
  build(c, { type: 'remove', at: p(-3, 0) })
  assert.ok(!c.lots['0,0'])
})
test('overlapping decks do not connect, and demolition respects vertical dependencies', () => {
  const c = createCity('跨层', 0)
  build(c, span(p(-4, 0), p(4, 0), 1, 1))
  const before = structuredClone(c)
  assert.ok(apply(c, span(p(0, -4), p(0, 4), 1, 1)).error)
  assert.deepEqual(c, before)
  build(c, span(p(0, -4), p(0, 4), 2, 2))
  assert.ok(!route(c, p(-4, 0), p(0, 4)).length)
  assert.ok(apply(c, { type: 'remove', at: p(-2, 0) }).error)
  build(c, { type: 'remove', at: p(0, 2) })
  build(c, { type: 'remove', at: p(-2, 0) })
})
test('integrity checks reject incompatible elevations and preserve the city budget', () => {
  const c = createCity('净空', 0)
  road(c, p(-4, 0), p(4, 0))
  const old = structuredClone(c)
  for (const e of [
    span(p(0, 0), p(0, 5), 1, 1),
    span(p(0, 0), p(0, 4), 0, 2),
    span(p(-3, -1), p(4, -1), 1, 3),
  ])
    assert.ok(apply(c, e).error)
  assert.deepEqual(old, c)
  build(c, span(p(0, -4), p(0, 4), 1, 1))
  assert.ok(!route(c, p(-4, 0), p(0, 4)).length)
  assert.ok(route(c, p(-4, 0), p(4, 0)).length)
})
test('independent left phases exclude straight traffic with clearance on all four switches', () => {
  const c = createCity('左转', 0)
  road(c, p(-4, 0), p(4, 0))
  road(c, p(0, -3), p(0, 3))
  const t = { cycle: 30, east: 50, offset: 0, leftEW: 4, leftNS: 6 }
  assert.equal(validTiming({ ...t, cycle: 13 }), false)
  build(c, { type: 'regulate', at: p(0, 0), timing: t })
  const l = c.lots['0,0']
  assert.deepEqual(
    [1, 8.9, 10, 13.5, 15, 22.6, 24, 29.6].map((n) => signalPhase(l, n)),
    [0, 2, 3, 2, 1, 2, 4, 2],
  )
  for (const [time, axis] of [
    [10, 0],
    [25, 1],
  ]) {
    assert.ok(allows(l, time, axis, -1))
    assert.ok(!allows(l, time, axis, 0) && !allows(l, time, axis, 1) && !allows(l, time, 1 - axis, -1))
  }
  const n = network(c)
  const plan = navigate(c, p(-1, 0), p(0, -2))
  const m = mobility(c, { ...n, routes: [{ ...plan, mode: 'car' }] })
  const a = m.state().cars[0]
  Object.assign(a, { pos: 0.2, rest: 0 })
  for (let j = 0; j < 175; j++) m.advance(0.05)
  assert.ok(a.pos < 0.6)
  for (let j = 0; j < 90; j++) m.advance(0.05)
  assert.ok(a.pos > 1)
})
test('live penalties avoid a standing queue without changing the occupied edge or destination', () => {
  const c = createCity('改道', 0)
  road(c, p(-5, 0), p(5, 0))
  road(c, p(-3, -1), p(3, -1))
  const net = network(c),
    find = planner(c, net),
    start = p(-5, 0),
    end = p(5, 0)
  const orig = find(start, end, null, 1)
  const load: Record<string, number> = {}
  for (let i = -2; i < 3; i++) load[i + ',0'] = 60
  assert.ok(!detour(find, orig.points, 0, 1, {}))
  const path = detour(find, orig.points, 0, 1, load)!
  assert.ok(path)
  assert.equal(key(path.points[1]), '-4,0')
  assert.equal(key(path.points.at(-1)!), '5,0')
  assert.ok(path.points.some((v) => v.z === -1))
})
test('residents travel separately, drive actual road vehicles and complete return journeys', () => {
  const c = createCity('居民', 0, true)
  const m = mobility(c, network(c))
  let observed = false
  for (let t = 0; t < 1500; t++) {
    if (t % 20 === 0) c.tick++
    m.advance(0.05)
    if (t % 100) continue
    const agent = m.state().cars.find((a) => a.citizen >= 0 && !a.rest)
    if (!agent) continue
    m.watch(agent.citizen)
    const r = m.report()
    assert.equal(r.watched?.id, agent.citizen + 1)
    assert.equal(r.watched?.path.length, agent.p.length)
    observed = true
  }
  const r = m.report()
  assert.ok(observed && r.residents.walking > 0 && r.residents.completed > c.pop && r.rerouted > 0)
  assert.equal(r.residents.housed, c.pop)
})
test('expanded metro supports more than 3,000 lots with independent mobility', () => {
  const c = regionCity(true)
  assert.ok(valid(c))
  assert.ok(Object.keys(c.lots).length > 3000 && c.pop > 40000)
  assert.ok(stats(c).utilities > 0.8)
  const n = network(c)
  assert.ok(n.routes.length > 700)
  const m = mobility(c, n)
  for (let i = 0; i < 300; i++) {
    if (i % 20 === 0) c.tick++
    m.advance(0.05)
  }
  assert.ok(m.report().residents.completed > 2000 && m.report().completed > 0)
})

test('the editable showcase consists solely of freely built spans and supports bidirectional through traffic', () => {
  const c = stackCity(),
    center = c.lots['-4,0']
  assert.ok(valid(c) && center.part && center.under)
  assert.equal(Object.keys(c.projects!).length, 10)
  for (const [a, b] of [
    [p(-15, 0), p(6, 0)],
    [p(-4, -14), p(-4, 14)],
  ])
    for (const [start, end] of [
      [a, b],
      [b, a],
    ]) {
      const trace = route(c, start, end)
      assert.ok(trace.length && trace.some((v) => v.project))
      assert.ok(!trace.some((v) => v.ramp))
    }
})
test('walkers in the motion stream follow the same home and destination as the inspector', () => {
  const c = createCity('步行', 0, true)
  const m = mobility(c, network(c))
  for (let i = 0; i < 25; i++) m.advance(0.05)
  const sample = m.sample(true)
  assert.ok(sample.walkers?.length)
  const first = sample.walkers[0]
  m.watch(first.id)
  const w = m.report().watched!
  assert.equal(key(first.points[0]), w.home)
  assert.equal(key(first.points.at(-1)!), w.destination)
  assert.deepEqual(first.points.map(key), w.path.map(key))
  for (let i = 1; i < first.points.length; i++)
    assert.equal(
      Math.abs(first.points[i].x - first.points[i - 1].x) +
        Math.abs(first.points[i].z - first.points[i - 1].z),
      1,
    )
})

test('retiming a junction does not displace residents already in traffic', () => {
  const c = createCity('信号调整', 0, true)
  const n = network(c)
  const m = mobility(c, n)
  for (let t = 0; t < 100; t++) m.advance(0.05)
  const before = m.report().residents
  assert.ok(before.driving > 0)
  const { x, z } = n.intersections[0]
  build(c, {
    type: 'regulate',
    at: p(x, z),
    control: 'signal',
    timing: { cycle: 35, east: 60, offset: 0, leftEW: 5 },
  })
  const changed = mobility(c, network(c), m.state())
  assert.deepEqual(changed.report().residents, before)
})
for (const approach of [true, false])
  test(
    'protected left through a ' +
      (approach ? 'single lane approach' : 'single lane exit') +
      ' clears the stop line',
    () => {
      const c = createCity('立交左转', 0)
      build(c, span(p(-5, 0), p(0, 0), 0, 1, approach))
      build(c, span(p(0, 0), p(0, -5), 1, 0, !approach))
      build(c, span(p(0, 0), p(5, 0), 1, 0))
      build(c, {
        type: 'regulate',
        at: p(0, 0),
        control: 'signal',
        timing: { cycle: 25, east: 60, offset: 0, leftEW: 5 },
      })
      const plan = navigate(c, p(-5, 0), p(0, -5))
      assert.ok(plan.points.length)
      const m = mobility(c, { ...network(c), routes: [{ ...plan, mode: 'car' }] })
      const car = m.state().cars[0]
      Object.assign(car, { rest: 0, pos: 0, lane: 0, blend: 0 })
      for (let t = 0; t < 1400; t++) m.advance(0.05)
      assert.ok(m.report().completed > 0, 'driver stuck on ' + car.pos)
    },
  )
