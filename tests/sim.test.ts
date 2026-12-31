import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  apply,
  createCity,
  describe,
  district,
  hash,
  key,
  network,
  path,
  quote,
  route,
  stats,
  step,
  terrain,
  valid,
  type City,
  type Kind,
  type Mode,
} from '@metro/simulation'
const empty = () => createCity('测试', 0)
function build(c: City, kind: Kind, x: number, z: number, end?: [number, number], mode?: Mode) {
  const result = apply(c, {
    type: 'build',
    kind,
    at: { x, z },
    end: end ? { x: end[0], z: end[1] } : undefined,
    mode,
  })
  assert.equal(result.error, '')
  return result
}
test('deterministic map and valid versioned snapshots', () => {
  const demo = createCity('城市', 0, true)
  assert.deepEqual(demo, createCity('城市', 0, true))
  assert.ok(valid(demo))
  assert.ok(!valid({ ...demo, cash: Infinity }))
  assert.ok(!valid({ ...demo, lots: { '0,0': demo.lots['1,0'] } }))
  assert.equal(terrain({ x: 15, z: 0 }, 0), '水域')
  assert.equal(terrain({ x: -38, z: 0 }, 0), '山地')
  assert.equal(terrain({ x: 97, z: 0 }, 0), '界外')
})
test('road overlap and rejection are atomic', () => {
  const c = empty()
  assert.equal(build(c, 'road', 0, 0, [2, 2]).cost, 500)
  assert.equal(build(c, 'road', 0, 0, [2, 2]).cost, 0)
  build(c, 'home', 0, 1)
  const before = structuredClone(c)
  assert.ok(apply(c, { type: 'build', at: { x: -3, z: 1 }, end: { x: 3, z: 1 }, kind: 'road' }).error)
  assert.deepEqual(c, before)
  assert.equal(path({ x: 0, z: 0 }, { x: 1e7, z: 1 }).length, 0)
  c.cash = 5
  assert.ok(quote(c, { type: 'build', kind: 'park', at: { x: 3, z: 1 } }).error)
})
test('residential move preserves upgrades and bulldozing refunds once', () => {
  const c = empty()
  assert.ok(quote(c, { type: 'build', kind: 'home', at: { x: 0, z: 0 } }).error)
  build(c, 'road', 0, 0, [3, 0])
  build(c, 'home', 0, 1)
  c.lots['0,1'].level = 3
  const at = { x: 2, z: 1 }
  assert.equal(apply(c, { type: 'move', from: { x: 0, z: 1 }, at }).cost, 100)
  assert.equal(c.lots[key(at)].level, 3)
  assert.equal(apply(c, { type: 'remove', at }).cost, -400)
  assert.ok(apply(c, { type: 'remove', at }).error)
})
test('idle, growth, ledger, fiscal policy and business', () => {
  const c = empty()
  for (let i = 0; i < 720; i++) step(c)
  assert.equal(c.pop, 0)
  assert.equal(c.cash, 80000)
  build(c, 'road', -2, 0, [2, 0])
  build(c, 'shop', 0, -1)
  build(c, 'home', 0, 1)
  build(c, 'park', 1, 1)
  const before = c.cash
  for (let i = 0; i < 720; i++) step(c)
  assert.ok(c.pop >= 20)
  assert.equal(c.history.length, 30)
  assert.equal(c.cash, before + c.history.reduce((sum, d) => sum + d.income - d.upkeep, 0))
  assert.ok(describe(c, c.lots['0,-1'], stats(c)).sales > 0)
  const happy = stats(c).happiness
  apply(c, { type: 'tax', rate: 18 })
  assert.ok(stats(c).happiness < happy)
  assert.ok(apply(c, { type: 'tax', rate: 50 }).error)
})
test('disconnected jobs and restoring access by railway', () => {
  const c = empty()
  build(c, 'road', -4, 0, [4, 0])
  build(c, 'shop', 3, 1)
  build(c, 'home', -3, 1)
  c.pop = 32
  assert.equal(stats(c).employed, 17)
  apply(c, { type: 'remove', at: { x: 0, z: 0 } })
  assert.equal(stats(c).employed, 0)
  build(c, 'rail', -3, -1)
  build(c, 'rail', 3, -1)
  assert.equal(network(c).lines, 1)
  assert.equal(stats(c).employed, 17)
})
test('routing honors direction, bridge premiums, tunnels, highway and flyover', () => {
  const c = empty(),
    a = { x: 0, z: 0 },
    b = { x: 4, z: 0 }
  build(c, 'road', 0, 0, [4, 0], 'oneway')
  assert.equal(route(c, a, b).length, 5)
  assert.equal(route(c, b, a).length, 0)
  assert.equal(build(c, 'road', 12, 0, [16, 0]).cost, 2000)
  assert.equal(build(c, 'road', -38, 0, [-36, 0], 'tunnel').cost, 1650)
  assert.equal(build(c, 'road', 1, 2, [3, 2], 'highway').cost, 600)
  build(c, 'road', -3, -2, [-3, 2], 'flyover')
  build(c, 'road', -4, 0, [-2, 0])
  assert.equal(route(c, { x: -4, z: 0 }, { x: -3, z: 1 }).length, 0)
})
test('transit paths and all civic buildings have a simulation effect', () => {
  const c = createCity('示范城', 0, true),
    s = stats(c),
    net = network(c)
  assert.equal(net.lines, 3)
  assert.equal(s.coverage, 100)
  for (const r of net.routes.filter((r) => r.mode === 'car' || r.mode === 'bus'))
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i]
      assert.equal(Math.hypot(a.x - b.x, a.z - b.z), 1)
    }
  const industrial = { x: -12, z: -8 }
  assert.ok(district(c, industrial).pollution > 0)
  apply(c, { type: 'remove', at: industrial })
  assert.ok(stats(c).utilities < 1)
})
test('repeatable edits cannot corrupt snapshots', () => {
  const c = empty()
  for (let i = 0; i < 350; i++) {
    const at = { x: Math.floor(hash(i, 7) * 20) - 10, z: Math.floor(hash(i, 8) * 20) - 10 }
    apply(c, i % 3 ? { type: 'build', kind: i % 2 ? 'park' : 'road', at } : { type: 'remove', at })
    step(c)
    assert.ok(valid(c))
  }
})
