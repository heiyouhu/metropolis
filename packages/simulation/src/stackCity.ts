import { apply, createCity, linked, stats, type Edit, type Kind } from './index'
import { hash, key, terrain, type Cell } from './world'
// Every span goes through the same pricing, clearance and topology checks
// as an individual construction command in an empty city.
export function stackCity() {
  const c = createCity('海岬立交', 0)
  const add = (e: Edit) => {
    const q = apply(c, e)
    if (q.error) throw Error(q.error + ' ' + JSON.stringify(e))
  }
  const p = (x: number, z: number) => ({ x: x - 4, z })
  const west = p(-5, 0),
    east = p(5, 0),
    north = p(0, -5),
    south = p(0, 5)
  function span(at: Cell, end: Cell, from: number, to: number, corner?: Cell) {
    add({
      type: 'curve',
      at,
      end,
      bend: corner ?? { x: (at.x + end.x) / 2, z: (at.z + end.z) / 2 },
      span: { from, to, single: !!corner },
      elevated: true,
    })
  }
  span(p(-11, 0), west, 0, 1)
  span(west, east, 1, 1)
  span(east, p(10, 0), 1, 0)
  span(p(0, -14), north, 0, 2)
  span(north, south, 2, 2)
  span(south, p(0, 14), 2, 0)
  span(west, south, 1, 2, p(-5, 5))
  span(south, east, 2, 1, p(5, 5))
  span(east, north, 1, 2, p(5, -5))
  span(north, west, 2, 1, p(-5, -5))
  for (const at of [west, south, east, north])
    add({
      type: 'regulate',
      at,
      control: 'signal',
      timing: {
        cycle: 24,
        east: 50,
        leftEW: 3,
        leftNS: 3,
        offset: at === west || at === east ? 0 : 12,
      },
    })
  const road = (at: Cell, end: Cell) => add({ type: 'build', kind: 'road', at, end, mode: 'boulevard' })
  for (const x of [-11, 10]) road(p(x, -14), p(x, 14))
  for (const z of [-14, 14]) road(p(-11, z), p(10, z))
  for (const x of [-8, 7]) for (const s of [-1, 1]) road(p(x, 14 * s), p(x, 4 * s))
  for (const z of [-11, -8, 8, 11]) {
    road(p(-11, z), p(-3, z))
    road(p(3, z), p(10, z))
  }
  for (let x = -17; x <= 7; x++)
    for (let z = -15; z <= 15; z++) {
      if (c.lots[key({ x, z })] || terrain({ x, z }, 0) !== '陆地' || !linked(c.lots, { x, z }))
        continue
      const r = hash(x, z, 183)
      const kind: Kind = r < 0.17 ? 'park' : r < 0.52 ? 'home' : r < 0.85 ? 'shop' : 'office'
      c.lots[key({ x, z })] = {
        x,
        z,
        kind,
        level: kind === 'park' ? 1 : Math.abs(z) > 8 && hash(x, z, 39) > 0.57 ? 3 : 1,
        born: 0,
      }
    }
  for (const [i, kind] of (
    ['power', 'water', 'police', 'hospital', 'school', 'fire'] as Kind[]
  ).entries()) {
    const l = c.lots[key(p(-10 + i, 15))]
    if (l && l.kind !== 'road') {
      l.kind = kind
      l.level = 1
    }
  }
  c.pop = Math.floor(stats(c).capacity * 0.8)
  c.cash = 275000
  return c
}
