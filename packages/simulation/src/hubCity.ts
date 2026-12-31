import { apply, createCity, linked, stats, type Kind, type Edit } from './index'
import { hash, key, terrain } from './world'

export function hubCity() {
  const c = createCity('云港枢纽', 0)
  const build = (edit: Edit) => {
    const q = apply(c, edit)
    if (q.error) throw Error(q.error + ' ' + JSON.stringify(edit))
  }
  build({ type: 'clover', at: { x: -3, z: 0 } })
  build({
    type: 'curve',
    at: { x: -14, z: 0 },
    bend: { x: -14, z: -11 },
    end: { x: -3, z: -11 },
    elevated: false,
  })
  build({
    type: 'curve',
    at: { x: -3, z: 11 },
    bend: { x: 6, z: 11 },
    end: { x: 6, z: 0 },
    elevated: true,
  })
  build({
    type: 'curve',
    at: { x: 6, z: 0 },
    bend: { x: 16, z: -5 },
    end: { x: 26, z: 0 },
    elevated: true,
  })
  for (let x = -18; x <= 29; x++)
    for (let z = -16; z <= 18; z++) {
      const p = { x, z },
        k = key(p)
      if (c.lots[k] || terrain(p, 0) !== '陆地') continue
      const axis = (x === -3 || z === 0) && Math.max(Math.abs(x + 3), Math.abs(z)) >= 7
      const grid =
        ((z <= -6 && x >= -6) || (z >= 6 && x <= -1) || (x <= -9 && z >= -2) || x >= 26) &&
        (x % 4 === 1 || x % 4 === -3 || z % 3 === 0)
      if (axis || grid)
        c.lots[k] = { ...p, kind: 'road', mode: axis ? 'highway' : 'normal', level: 1, born: 0 }
    }
  for (let x = -18; x <= 29; x++)
    for (let z = -16; z <= 18; z++) {
      const p = { x, z },
        k = key(p),
        r = hash(x, z, 7)
      if (c.lots[k] || terrain(p, 0) !== '陆地' || !linked(c.lots, p) || r < 0.12) continue
      const core = Math.hypot(x - 1, z + 9) < 5.4
      const kind: Kind =
        r < 0.21
          ? 'park'
          : x < -13 && z > 5
            ? 'plant'
            : core
              ? r < 0.57
                ? 'office'
                : 'shop'
              : r < 0.78
                ? 'home'
                : 'shop'
      c.lots[k] = {
        ...p,
        kind,
        level: kind === 'park' ? 1 : core ? 3 : r > 0.57 || z < -5 ? 2 : 1,
        born: 0,
      }
    }
  for (const [x, z, kind] of [
    [-12, 4, 'water'],
    [-14, 4, 'power'],
    [2, -8, 'hospital'],
    [-6, 10, 'school'],
    [-5, 13, 'fire'],
    [3, -11, 'police'],
  ] as const) {
    const l = c.lots[key({ x, z })]
    if (l && l.kind !== 'road') {
      l.kind = kind
      l.level = 1
    }
  }
  c.cash = 235000
  c.pop = Math.round(stats(c).capacity * 0.81)
  return c
}
