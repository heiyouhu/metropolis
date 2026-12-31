import { createCity, linked, stats, type Kind, type City } from './index'
import { hash, key, terrain } from './world'

// Optional large save used both for play and performance regression.
export function regionCity(expanded = false): City {
  const c = createCity(expanded ? '海湾都市圈' : '临港都会区', 0, true)
  const radius = expanded ? 21 : 12
  for (const x0 of [65, -64]) {
    for (let x = Math.min(0, x0); x <= Math.max(0, x0); x++) {
      const z = -6
      c.lots[key({ x, z })] ??= {
        x,
        z,
        kind: 'road',
        level: 1,
        born: 0,
        mode: terrain({ x, z }, 0) === '山地' ? 'tunnel' : 'highway',
      }
    }
    for (let i = -radius; i <= radius; i++)
      for (let j = -radius; j <= radius; j++) {
        const x = x0 + i,
          z = -6 + j
        if ((i % 4 === 0 || j % 3 === 0) && terrain({ x, z }, 0) === '陆地') {
          c.lots[key({ x, z })] = {
            x,
            z,
            kind: 'road',
            level: 1,
            born: 0,
            mode: j === 0 ? 'boulevard' : 'normal',
          }
        }
      }
    for (let i = -radius; i <= radius; i++)
      for (let j = -radius; j <= radius; j++) {
        const x = x0 + i,
          z = -6 + j,
          k = key({ x, z })
        if (c.lots[k] || terrain({ x, z }, 0) !== '陆地' || !linked(c.lots, { x, z })) continue
        const v = hash(x, z, 42)
        if (v < 0.09) continue
        const kind: Kind =
          v < 0.18
            ? 'park'
            : j < -6 && x0 < 0
              ? 'plant'
              : v < 0.36
                ? 'shop'
                : v < 0.45
                  ? 'office'
                  : 'home'
        const level =
          kind === 'park' || kind === 'plant' ? 1 : Math.hypot(i, j) < 5 ? 3 : hash(x, z) > 0.56 ? 2 : 1
        c.lots[k] = { x, z, kind, level, born: 0 }
      }
    for (const [i, j, kind] of [
      [-1, 1, 'rail'],
      [1, -1, 'hospital'],
      [1, 1, 'power'],
      [-2, 1, 'water'],
      [2, -1, 'school'],
      [-2, -1, 'police'],
      [2, 1, 'fire'],
    ] as const) {
      const x = x0 + i,
        z = j - 6
      if (terrain({ x, z }, 0) === '陆地') c.lots[key({ x, z })] = { x, z, kind, level: 1, born: 0 }
    }
  }
  if (expanded) {
    c.cash = 750000
    for (const l of Object.values(c.lots)) {
      if (l.kind === 'home' && Math.abs(l.x) > 40 && l.level === 1) l.level = 2
      if (l.kind === 'shop' && Math.abs(l.x) > 40 && l.level === 1) l.level = 2
    }
    for (const x0 of [-65, 65])
      for (const z0 of [-21, 9])
        for (const dx of [-14, 14]) {
          for (const [i, kind] of [
            'power',
            'water',
            'school',
            'hospital',
            'police',
            'fire',
          ].entries()) {
            const l = c.lots[key({ x: x0 + dx + (i % 3), z: z0 + (i < 3 ? -1 : 1) })]
            if (l && l.kind !== 'road') {
              l.kind = kind as Kind
              l.level = 1
            }
          }
        }
  }
  c.pop = Math.floor(stats(c).capacity * 0.78)
  return c
}
