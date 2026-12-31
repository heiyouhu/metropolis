import * as T from 'three'
import { signalPhase, type Network, type Cell } from '@metro/simulation'
import type { Batch } from './batch'
export function signals(b: Batch, net: Network) {
  const stops = net.intersections.filter((l) => l.control !== 'yield')
  const mat = b.m.glow,
    lenses = new T.InstancedMesh(
      new T.BoxGeometry(0.052, 0.038, 0.052),
      mat,
      stops.length * 4 +
        stops.reduce((n, l) => n + (l.timing?.leftEW ? 6 : 0) + (l.timing?.leftNS ? 6 : 0), 0),
    )
  const red = new T.Color('#ff2415'),
    green = new T.Color('#4eff88')
  // Allocate slots only for fitted left-turn heads. Three luminous bars
  // form the arrow, sharing the main lens batch and its single draw call.
  const arrows: { stop: number; axis: number; start: number }[] = []
  lenses.count = stops.length * 4
  stops.forEach(({ x, z }, i) => {
    for (let j = 0; j < 4; j++) {
      const dx = j === 1 || j === 2 ? -0.38 : 0.38,
        dz = j > 1 ? -0.38 : 0.38
      const h = (stops[i].deck ?? 0) * 0.44
      b.add(x + dx, h + 0.024, z + dz, 0.017, 0.236, 0.017, '#374046')
      b.add(x + dx, h + 0.226, z + dz, 0.05, 0.101, 0.05, '#18232a')
      lenses.setMatrixAt(i * 4 + j, new T.Matrix4().makeTranslation(x + dx, h + 0.287, z + dz))
      const split = j % 2 ? stops[i].timing?.leftNS : stops[i].timing?.leftEW
      if (split) {
        arrows.push({ stop: i, axis: j % 2, start: lenses.count })
        const frame = new T.Matrix4().makeRotationY((j * Math.PI) / 2 + Math.PI / 2)
        frame.setPosition(x + dx, h + 0.237, z + dz)
        for (const k of [0, 1, -1]) {
          const bar = new T.Matrix4().makeRotationZ(k * 0.73)
          bar.scale(new T.Vector3(k ? 0.36 : 0.86, 0.21, 1.07))
          bar.setPosition(k ? -0.014 : 0, k * 0.006, 0)
          lenses.setMatrixAt(lenses.count++, bar.premultiply(frame))
        }
      }
    }
  })
  let frame = -1
  function update(time: number) {
    if (Math.floor(time * 10) === frame) return
    frame = Math.floor(time * 10)
    stops.forEach((l, i) => {
      const phase = signalPhase(l, time)
      for (let j = 0; j < 4; j++) lenses.setColorAt(i * 4 + j, j % 2 === phase ? green : red)
    })
    for (const a of arrows) {
      const color = signalPhase(stops[a.stop], time) === 3 + a.axis ? green : red
      for (let i = 0; i < 3; i++) lenses.setColorAt(a.start + i, color)
    }
    if (lenses.instanceColor) lenses.instanceColor.needsUpdate = true
  }
  update(0)
  return { lenses, update }
}
// Tangent-continuous turns join the two offset lane centre lines.
export function lanePoint(p: Cell[], pos: number, offset: number) {
  const i = Math.floor(pos),
    u = pos - i,
    a = p[i],
    b = p[i + 1],
    dx = b.x - a.x,
    dz = b.z - a.z
  const mid = Math.round(pos),
    v = p[mid],
    prev = p[mid - 1],
    next = p[mid + 1]
  if (prev && next && Math.abs(pos - mid) < 0.46) {
    const ax = v.x - prev.x,
      az = v.z - prev.z,
      bx = next.x - v.x,
      bz = next.z - v.z
    if (ax !== bx || az !== bz) {
      const t = (pos - mid + 0.46) / 0.92,
        s = 1 - t
      const startX = -ax * 0.46 - az * offset,
        startZ = -az * 0.46 + ax * offset
      const controlX = -(az + bz) * offset,
        controlZ = (ax + bx) * offset
      const endX = bx * 0.46 - bz * offset,
        endZ = bz * 0.46 + bx * offset
      const angle = Math.atan2(
        -(s * (controlZ - startZ) + t * (endZ - controlZ)),
        s * (controlX - startX) + t * (endX - controlX),
      )
      return {
        x: v.x + s * s * startX + 2 * t * s * controlX + t * t * endX,
        z: v.z + s * s * startZ + 2 * t * s * controlZ + t * t * endZ,
        angle,
      }
    }
  }
  return { x: a.x + dx * u - dz * offset, z: a.z + dz * u + dx * offset, angle: Math.atan2(-dz, dx) }
}
