import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  createCity,
  apply,
  valid,
  navigate,
  route,
  network,
  junction,
  key,
  mobility,
  metres,
  layout,
  projects,
  signalPhase,
  phaseInfo,
  rampLine,
  hubCity,
  regionCity,
  type City,
  type Design,
  type Edit,
  type Cell,
} from '@metro/simulation'

const blank = () => createCity('交通测试', 0)
const p = (x: number, z: number) => ({ x, z })
const origin = p(0, 0)
const design: Design = { type: 'curve', at: p(-6, 0), bend: p(0, -4), end: p(6, 0), elevated: false }
function commit(c: City, e: Edit) {
  const q = apply(c, e)
  assert.equal(q.error, '')
  assert.ok(valid(c))
  return q
}
function road(c: City, at: Cell, end: Cell) {
  return commit(c, { type: 'build', kind: 'road', at, end })
}
test('two middle connections split both directions, retain speed and survive demolition', () => {
  const c = blank()
  commit(c, design)
  const a = p(0, -2),
    b = p(4, -1)
  commit(c, { type: 'regulate', at: a, limit: 60 })
  const cost = road(c, a, p(0, 4)).cost
  assert.equal(cost, 720)
  assert.ok(junction(c, a))
  commit(c, { type: 'join', at: b })
  road(c, p(4, 4), b)
  assert.equal(c.lots[key(b)].ports, 2)
  assert.equal(c.lots[key(b)].limit, 60)
  const loaded = JSON.parse(JSON.stringify(c))
  assert.ok(valid(loaded))
  const path = route(loaded, p(0, 4), p(4, 4))
  assert.ok(path.some((v) => v.project) && path.some((v) => key(v) === key(b)))
  assert.equal(route(loaded, p(4, 4), p(0, 4)).length, path.length)
  commit(c, { type: 'remove', at: p(-3, -1) })
  assert.equal(route(c, p(0, 4), p(4, 4)).length, 0)
  assert.equal(c.lots[key(a)].ports, undefined)
})
test('a blocked spur or attempt to join a viaduct spends nothing', () => {
  for (const elevated of [false, true]) {
    const c = blank()
    commit(c, { ...design, elevated })
    commit(c, { type: 'build', kind: 'park', at: p(0, 2) })
    const before = structuredClone(c)
    assert.ok(apply(c, { type: 'build', kind: 'road', at: p(0, -2), end: p(0, 3) }).error)
    if (elevated) assert.ok(apply(c, { type: 'join', at: p(0, -2) }).error)
    assert.deepEqual(c, before)
  }
})
test('all eight slips can change independently without moving the merge endpoints', () => {
  for (let index = 0; index < 8; index++) {
    const c = blank()
    commit(c, { type: 'clover', at: origin })
    const [id, project] = projects(c)[0]
    const old = rampLine(layout(project.design), index)
    const q = commit(c, { type: 'ramp', id, index, shape: { x: 0.06, z: 0, limit: 25, bias: 30 } })
    assert.equal(q.cost, 350)
    const after = rampLine(layout(project.design), index)
    assert.deepEqual(old[0], after[0])
    assert.deepEqual(old.at(-1), after.at(-1))
    assert.notDeepEqual(old[36], after[36])
    assert.equal(layout(project.design).paths.filter((a) => a.some((v) => v.cap === 25)).length, 1)
    assert.ok(valid(JSON.parse(JSON.stringify(c))))
  }
})
test('closing a ramp removes its directed route and reopening restores the speed cap', () => {
  const c = blank()
  commit(c, { type: 'clover', at: origin })
  const [id, project] = projects(c)[0]
  const [west, , , south] = layout(project.design).ports
  const e = { type: 'ramp' as const, id, index: 0, shape: { x: 0, z: 0, limit: 25, closed: true } }
  commit(c, e)
  assert.equal(route(c, west, south).length, 0)
  assert.ok(route(c, south, west).length > 0)
  commit(c, { ...e, shape: { ...e.shape, closed: false } })
  const path = navigate(c, west, south)
  assert.ok(path.points.some((v) => v.ramp))
  assert.ok(path.lanes.every((v) => v === 0))
  const m = mobility(c, { ...network(c), routes: [{ ...path, mode: 'car' }] })
  let samples = 0
  for (let i = 0; i < 1200; i++) {
    m.advance(0.05)
    if (m.report().onRamp) {
      samples++
      assert.ok(m.sample().positions[1] * metres * 3.6 < 25.001)
    }
  }
  assert.ok(samples > 100)
})
test('invalid geometry and manipulated signal values are rejected atomically', () => {
  const c = hubCity(),
    [id] = projects(c)[0]
  const original = structuredClone(c)
  for (const e of [
    { type: 'ramp', id, index: 9, shape: { x: 0, z: 0, limit: 30 } },
    { type: 'ramp', id, index: 0, shape: { x: 1.5, z: -1.5, limit: 30 } },
    { type: 'ramp', id, index: 2, shape: { x: NaN, z: 0, limit: 40 } },
    { type: 'regulate', at: p(-10, 0), timing: { cycle: 8, east: 10, offset: 9 } },
  ] as Edit[])
    assert.ok(apply(c, e).error)
  assert.deepEqual(c, original)
  c.lots['-10,0'].timing = { cycle: 0, east: 50, offset: 0 }
  assert.ok(!valid(c))
})
test('inner and outer approaches obey left and right turn lane restrictions', () => {
  const c = blank()
  road(c, p(-1, 0), p(1, 0))
  road(c, p(0, -1), p(0, 1))
  const west = p(-1, 0),
    north = p(0, -1),
    south = p(0, 1)
  assert.equal(navigate(c, west, north).lanes[0], 1)
  assert.equal(navigate(c, west, south).lanes[0], 0)
  assert.equal(navigate(c, west, north, 0).points.length, 0)
  assert.equal(navigate(c, west, south, 1).points.length, 0)
  assert.ok(navigate(c, west, north, 1).points.length)
  road(c, p(-3, 0), west)
  const planned = navigate(c, p(-3, 0), north, 0)
  assert.equal(planned.lanes[0], 0)
  assert.equal(planned.lanes[2], 1)
})
test('timing, offset and both clearance intervals affect signals and lane routing', () => {
  const c = blank()
  road(c, p(-4, 0), p(4, 0))
  road(c, p(0, -1), p(0, 1))
  const l = c.lots['0,0']
  commit(c, { type: 'regulate', at: origin, timing: { cycle: 20, east: 65, offset: 4 } })
  assert.equal(phaseInfo(l, 0).green, 12.09)
  assert.deepEqual(
    [0, 8.2, 9, 15.6, 16].map((t) => signalPhase(l, t)),
    [0, 2, 1, 2, 0],
  )
  const fast = navigate(c, p(-4, 0), p(4, 0)).cost
  commit(c, { type: 'regulate', at: origin, timing: { cycle: 20, east: 25, offset: 4 } })
  assert.ok(navigate(c, p(-4, 0), p(4, 0)).cost > fast)
  commit(c, { type: 'regulate', at: origin, control: 'yield' })
  assert.equal(signalPhase(l, 0), -1)
  commit(c, { type: 'regulate', at: origin, timing: null, control: 'signal' })
  assert.equal(l.timing, undefined)
})
test('planned lanes continue discharging both approaches in a 360 second regional run', () => {
  const c = regionCity(),
    n = network(c)
  assert.ok(n.routes.filter((r) => r.lanes?.length === r.points.length - 1).length > 450)
  const m = mobility(c, n)
  let half = 0
  for (let i = 0; i < 7200; i++) {
    if (i % 20 === 0) c.tick++
    if (i === 3600) half = m.report().completed
    m.advance(0.05)
  }
  const report = m.report()
  assert.ok(
    report.completed > half + 350 && report.changes > 100 && report.queued < report.active * 0.75,
  )
})
test('a new curved spur cuts the older curve only after the entire new corridor is legal', () => {
  const c = blank()
  commit(c, design)
  const spur: Design = { type: 'curve', at: p(0, -2), end: p(2, 5), bend: p(0, 2), elevated: false }
  commit(c, { type: 'build', kind: 'park', at: p(2, 5) })
  const before = structuredClone(c)
  assert.ok(apply(c, spur).error)
  assert.deepEqual(c, before)
  commit(c, { type: 'remove', at: p(2, 5) })
  commit(c, spur)
  assert.equal(c.lots['0,-2'].ports, 3)
  assert.ok(route(c, design.at, spur.end).some((v) => key(v) === '0,-2'))
  commit(c, { type: 'remove', at: p(0, 0) })
  assert.equal(c.lots['0,-2'].ports, 2)
})
