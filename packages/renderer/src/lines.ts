import * as T from 'three'
import { key, type City, type Network } from '@metro/simulation'
import { Batch, type Palette } from './batch'
const palette = { rail: '#f37f52', metro: '#4affdc', bus: '#ffd848' }
export function lineMap(c: City, net: Network, m: Palette) {
  const material = new T.MeshBasicMaterial({
    depthWrite: false,
    depthTest: false,
    transparent: true,
    opacity: 0.94,
  })
  const b = new Batch(m)
  for (const r of net.routes) {
    if (r.mode === 'car' || r.mode === 'truck') continue
    const color = palette[r.mode]
    for (let i = 1; i < r.points.length; i++) {
      const p = r.points[i - 1],
        q = r.points[i]
      const d = Math.hypot(p.x - q.x, p.z - q.z)
      b.add(
        (p.x + q.x) / 2,
        0.12,
        (p.z + q.z) / 2,
        d + 0.09,
        0.018,
        0.115,
        color,
        material,
        'box',
        Math.atan2(p.z - q.z, q.x - p.x),
      )
    }
  }
  for (const l of Object.values(c.lots)) {
    if (l.kind !== 'bus' && l.kind !== 'metro' && l.kind !== 'rail') continue
    b.add(l.x, 0.14, l.z, 0.39, 0.028, 0.39, palette[l.kind], material, 'round')
    if (l.kind === 'bus') {
      const nearby = net.routes.find(
        (r) =>
          r.mode === 'bus' && r.points.some((p) => Math.abs(l.x - p.x) + Math.abs(l.z - p.z) === 1),
      )
      const p = nearby?.points.find(
        (t) => Math.abs(l.x - t.x) + Math.abs(l.z - t.z) === 1 && c.lots[key(t)]?.kind === 'road',
      )
      if (p)
        b.add(
          (p.x + l.x) / 2,
          0.12,
          (p.z + l.z) / 2,
          1,
          0.015,
          0.08,
          palette.bus,
          material,
          'box',
          Math.atan2(p.z - l.z, l.x - p.x),
        )
    }
  }
  const root = b.finish()
  root.traverse((o) => {
    o.renderOrder = 6
    o.castShadow = false
    o.receiveShadow = false
  })
  return { root, material }
}
