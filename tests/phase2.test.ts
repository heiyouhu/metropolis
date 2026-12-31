import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  createCity,
  key,
  terrain,
  network,
  route,
  regionCity,
  valid,
  mobility,
  signalPhase,
  metres,
  type City,
  type Cell,
  type Network,
} from '@metro/simulation'
function road(c: City, at: Cell, end: Cell) {
  const result = apply(c, { kind: 'road', type: 'build', at, end })
  assert.equal(result.error, '')
}
test('expanded sites are playable and validated at both ends of the map', () => {
  const c = createCity('边界', 0)
  for (const x of [65, -64]) {
    road(c, { x, z: -6 }, { x: x + 2, z: -6 })
    assert.equal(terrain({ x, z: -6 }, 0), '陆地')
  }
  assert.equal(terrain({ x: 96, z: 96 }, 0) !== '界外', true)
  assert.equal(terrain({ x: 97, z: 0 }, 0), '界外')
  assert.ok(valid(c))
})
test('corridor bypasses intact parks and connects both gates', () => {
  const c = createCity('公园', 0),
    a = { x: -4, z: 1 },
    b = { x: 4, z: 1 }
  apply(c, { type: 'build', kind: 'park', at: { x: 0, z: 1 } })
  const q = apply(c, { type: 'build', kind: 'road', avoid: true, at: a, end: b })
  assert.equal(q.error, '')
  assert.equal(q.cost, 1100)
  assert.equal(c.lots['0,1'].kind, 'park')
  assert.equal(route(c, a, b).length, 11)
})
test('retrofitting is atomic and traffic rules survive serialization', () => {
  const c = createCity('改造', 0),
    a = { x: -4, z: 1 },
    b = { x: 4, z: 1 }
  road(c, a, b)
  const q = apply(c, { type: 'build', kind: 'road', at: b, end: a, upgrade: true, mode: 'oneway' })
  assert.equal(q.cost, 675)
  assert.equal(route(c, a, b).length, 0)
  assert.equal(route(c, b, a).length, 9)
  const before = structuredClone(c)
  assert.ok(
    apply(c, {
      type: 'build',
      kind: 'road',
      at: a,
      end: { x: 5, z: 1 },
      upgrade: true,
      mode: 'highway',
    }).error,
  )
  assert.deepEqual(c, before)
  apply(c, { type: 'regulate', at: a, limit: 30, control: 'yield' })
  assert.equal(JSON.parse(JSON.stringify(c)).lots[key(a)].limit, 30)
  assert.equal(signalPhase(c.lots[key(a)], 5), -1)
  assert.ok(apply(c, { type: 'regulate', at: a, limit: 123 }).error)
})
test('vehicles queue at red, cross during release and respect speed limits', () => {
  const c = createCity('通行', 0)
  road(c, { x: -4, z: 0 }, { x: 4, z: 0 })
  road(c, { x: 0, z: -1 }, { x: 0, z: 1 })
  for (const l of Object.values(c.lots)) l.limit = 30
  const net = network(c),
    points = route(c, { x: -4, z: 0 }, { x: 4, z: 0 })
  const fixture: Network = {
    ...net,
    routes: Array.from({ length: 6 }, () => ({ points, mode: 'car' })),
  }
  const m = mobility(c, fixture)
  let stopped = false,
    max = 0,
    minGap = Infinity
  for (let frame = 0; frame < 2400; frame++) {
    m.advance(0.05)
    const { positions } = m.sample()
    for (let i = 0; i < 6; i++) {
      const u = positions[i * 2]
      if (u < 0) continue
      max = Math.max(max, positions[i * 2 + 1] * metres * 3.6)
      if (
        u > 3.35 &&
        u < 3.5 &&
        positions[i * 2 + 1] < 0.002 &&
        signalPhase(c.lots['0,0'], (frame + 1) * 0.05) === 1
      )
        stopped = true
      for (let j = i + 2; j < 6; j += 2)
        if (positions[j * 2] >= 0) minGap = Math.min(minGap, Math.abs(u - positions[j * 2]))
    }
  }
  assert.ok(stopped)
  assert.ok(max <= 30.001 && max > 29)
  assert.ok(minGap > 0.207, 'minimum lane spacing ' + minGap)
  assert.ok(m.report().completed > 5)
})
test('long run has observable queues, freight, cleared junctions and repeatable throughput', () => {
  const c = createCity('交通', 0, true),
    net = network(c),
    a = mobility(c, net),
    b = mobility(c, net)
  assert.ok(net.intersections.length > 40)
  for (let i = 0; i < 1600; i++) {
    a.advance(0.05)
    b.advance(0.05)
  }
  const s = a.report()
  assert.ok(s.queued > 0 && s.completed > 60 && s.freight > 0)
  assert.deepEqual(s, b.report())
  for (let i = 0; i < 1200; i++) a.advance(0.05)
  assert.ok(a.report().completed > s.completed + 15)
})
test('regional network can route from east to west', () => {
  const c = regionCity()
  assert.ok(valid(c) && Object.keys(c.lots).length > 1500)
  assert.ok(route(c, { x: -64, z: -6 }, { x: 65, z: -6 }).length >= 130)
})
test('unrelated construction preserves the moving fleet', () => {
  const c = createCity('保留交通', 0, true),
    a = mobility(c, network(c))
  for (let i = 0; i < 250; i++) a.advance(0.05)
  apply(c, { type: 'build', kind: 'park', at: { x: 65, z: -6 } })
  const b = mobility(c, network(c), a.state())
  assert.deepEqual(a.sample(true), b.sample(true))
  for (let i = 0; i < 100; i++) {
    a.advance(0.05)
    b.advance(0.05)
  }
  assert.deepEqual(a.sample(true), b.sample(true))
})
