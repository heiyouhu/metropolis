import { drive } from './express'
import * as T from 'three'
import { signals, lanePoint } from './signals'
import { roadTrips, type Motion, hash, key, shore, type City, type Network } from '@metro/simulation'
import { Batch, type Palette } from './batch'
const paint = ['#d14a33', '#e9e8dc', '#356493', '#eeae33', '#d4e0ef', '#3d4a55', '#868b95', '#ffffff']
export function traffic(c: City, m: Palette, net: Network) {
  const b = new Batch(m),
    trains = net.routes.filter((r) => r.mode === 'rail' || r.mode === 'metro')
  addCables(b, c)
  const cars = roadTrips(net)
  const visible = [...cars, ...trains],
    n = cars.length,
    units = n + trains.length * 4
  const mesh = (count: number, mat: T.Material = m.solid) =>
    new T.InstancedMesh(new T.BoxGeometry(), mat, count)
  const bodies = mesh(units),
    tops = mesh(units),
    people = mesh(n * 2),
    heads = mesh(n * 2),
    legs = mesh(n * 4),
    lights = mesh(n * 2, m.glow),
    tires = mesh(n * 2)
  const root = new T.Group(),
    dummy = new T.Object3D(),
    models = [bodies, tops, people, heads, legs, lights, tires]
  for (const model of models) {
    model.frustumCulled = false
    root.add(model)
  }
  const rides = visible.map(({ points, mode }, i) => {
    const track = mode === 'rail' || mode === 'metro'
    const a = points[0],
      z = points.at(-1)!
    const length = track ? Math.hypot(a.x - z.x, a.z - z.z) : points.length - 1
    if (mode === 'rail') {
      const angle = Math.atan2(a.z - z.z, z.x - a.x)
      b.add(
        (a.x + z.x) / 2,
        0.32,
        (a.z + z.z) / 2,
        length,
        0.05,
        0.19,
        '#808581',
        m.solid,
        'box',
        angle,
      )
      for (const side of [-1, 1])
        b.add(
          (a.x + z.x) / 2 + Math.sin(angle) * side * 0.05,
          0.37,
          (a.z + z.z) / 2 + Math.cos(angle) * side * 0.05,
          length,
          0.009,
          0.012,
          '#393a41',
          m.solid,
          'box',
          angle,
        )
      for (let j = 0; j < length; j += 1.5)
        b.add(
          a.x + ((z.x - a.x) * j) / length,
          0.02,
          a.z + ((z.z - a.z) * j) / length,
          0.064,
          0.3,
          0.07,
          '#b6b7b1',
        )
    }
    const color = new T.Color(
      mode === 'truck'
        ? '#f2e6d2'
        : mode === 'car'
          ? paint[i % 8]
          : mode === 'bus'
            ? '#ffc839'
            : mode === 'metro'
              ? '#22c8b8'
              : '#d44e3a',
    )
    const base = track ? n + (i - n) * 4 : i
    for (let k = 0; k < (track ? 4 : 1); k++) {
      bodies.setColorAt(base + k, color)
      tops.setColorAt(base + k, new T.Color(track ? '#def2f7' : '#394959'))
    }
    if (i < n)
      for (let k = 0; k < 2; k++) {
        people.setColorAt(i * 2 + k, new T.Color(paint[(i + k) % 8]))
        heads.setColorAt(i * 2 + k, new T.Color('#e7b084'))
        tires.setColorAt(i * 2 + k, new T.Color('#252833'))
        lights.setColorAt(i * 2 + k, new T.Color(k ? '#ff5036' : '#fff7c9'))
        for (let h = 0; h < 2; h++) legs.setColorAt(i * 4 + k * 2 + h, new T.Color('#25334b'))
      }
    return { mode, points, track, base, length, pos: hash(i, 13) * length }
  })
  const lightsAt = signals(b, net)
  root.add(b.finish(), lightsAt.lenses)
  let elapsed = 0,
    current: Motion | undefined,
    previous: Motion | undefined
  let walkers: NonNullable<Motion['walkers']> = []
  function motion(m: Motion) {
    if (m.walkers) walkers = m.walkers
    for (const { id, points } of m.paths ?? []) {
      const r = rides[id]
      r.points = points
      r.length = points.length - 1
    }
    previous = current
    current = m
    elapsed = 0
    lightsAt.update(m.time)
  }
  const frustum = new T.Frustum(),
    matrix = new T.Matrix4(),
    bound = new T.Sphere(new T.Vector3(), 0.55)
  const colors = new Map(models.map((model) => [model, model.instanceColor?.array.slice()]))
  function update(dt: number, distance = 0, camera?: T.Camera) {
    if (camera)
      frustum.setFromProjectionMatrix(
        matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
      )
    for (const part of models) part.count = 0
    const detail = distance < 36
    for (const part of [people, legs, heads, tires]) part.visible = detail
    let pitch = 0
    const place = (
      model: typeof bodies,
      i: number,
      x: number,
      y: number,
      z: number,
      angle: number,
      w: number,
      h: number,
      d: number,
    ) => {
      dummy.rotation.set(0, angle, pitch, 'YXZ')
      dummy.position.set(x, y, z)
      dummy.scale.set(w, h, d)
      dummy.updateMatrix()
      const j = model.count++
      model.setMatrixAt(j, dummy.matrix)
      const source = colors.get(model)
      if (source && model.instanceColor) {
        const out = model.instanceColor.array
        out[j * 3] = source[i * 3]
        out[j * 3 + 1] = source[i * 3 + 1]
        out[j * 3 + 2] = source[i * 3 + 2]
      }
    }
    elapsed += dt
    const f =
      current && previous ? Math.min(1, elapsed / Math.max(0.001, current.time - previous.time)) : 1
    rides.forEach((r, i) => {
      const { mode, points, track, length, base } = r
      if (!track && current) {
        const dest = current.positions[2 * i],
          src = previous?.positions[2 * i] ?? dest
        r.pos = Math.min(
          length - 0.00001,
          dest < 0 ? 0 : src < 0 || dest < src ? dest : src + (dest - src) * f,
        )
      }
      const from = points[track ? 0 : Math.floor(r.pos)],
        to = points[track ? 1 : Math.floor(r.pos) + 1]
      const lot = c.lots[key(from)],
        next = c.lots[key(to)]
      const dx = (to.x - from.x) / (track ? length : 1),
        dz = (to.z - from.z) / (track ? length : 1)
      const t = track ? r.pos : r.pos % 1
      const destLane = current?.offsets[i] ?? 0.239
      const lane = destLane + ((previous?.offsets[i] ?? destLane) - destLane) * (1 - f)
      const custom = !track && (from.project || to.project) ? drive(points, r.pos, lane) : null
      pitch = custom?.pitch ?? 0
      const { x, z, angle } = track
        ? { x: from.x + t * dx, z: from.z + t * dz, angle: Math.atan2(-dz, dx) }
        : (custom ?? lanePoint(points, r.pos, lane))
      const high = (l: typeof lot) =>
        l.mode === 'flyover' && ((l.dir ?? 0) % 2 === 0 ? dx : dz) ? 0.255 : 0
      const y =
        !track && current && current.positions[2 * i] < 0
          ? -20
          : track
            ? mode === 'rail'
              ? 0.38
              : -0.6
            : custom?.rise !== undefined
              ? 0.035 + custom.rise
              : 0.027 + high(lot) * (1 - t) + high(next) * t
      bound.center.set(x, y, z)
      const show = track || (y > -10 && (!camera || frustum.intersectsSphere(bound)))
      const size = mode === 'car' ? 0.166 : 0.31
      if (show)
        for (let k = 0; k < (track ? 4 : 1); k++) {
          place(
            bodies,
            base + k,
            x - dx * k * 0.327,
            y + 0.035,
            z - dz * k * 0.327,
            angle,
            size,
            0.043,
            0.078,
          )
          place(
            tops,
            base + k,
            x - dx * k * 0.327,
            y + (mode === 'truck' ? 0.098 : 0.063),
            z - dz * k * 0.327,
            angle,
            size * (mode === 'car' ? 0.61 : 0.92),
            mode === 'truck' ? 0.09 : 0.026,
            0.068,
          )
        }
      if (i < n) {
        for (let k = 0; k < 2; k++) {
          const dir = k ? -1 : 1
          if (!show) continue
          pitch = custom?.pitch ?? 0
          place(
            lights,
            i * 2 + k,
            x + Math.cos(angle) * dir * size * 0.5,
            y + 0.037,
            z - Math.sin(angle) * dir * size * 0.5,
            angle,
            0.006,
            0.013,
            0.065,
          )
          if (detail)
            place(
              tires,
              i * 2 + k,
              x + Math.cos(angle) * dir * size * 0.31,
              y + 0.016,
              z - Math.sin(angle) * dir * size * 0.31,
              angle,
              0.033,
              0.033,
              0.084,
            )
        }
      }
      if (track) r.pos = (r.pos + dt * 1.4) % length
    })
    if (detail && current) {
      const now = current.time - (current.time - (previous?.time ?? current.time)) * (1 - f)
      pitch = 0
      for (const person of walkers) {
        if (now >= person.end || now < person.start) continue
        const length = person.points.length - 1
        const progress = ((now - person.start) / (person.end - person.start)) * length
        const i = Math.floor(progress),
          p = person.points[i],
          q = person.points[i + 1]
        if (c.lots[key(p)]?.mode === 'highway') continue
        const { x, z, angle } = lanePoint(person.points, progress, 0.374 + (person.id % 5) * 0.013)
        bound.center.set(x, 0, z)
        if (camera && !frustum.intersectsSphere(bound)) continue
        const k = person.id % (2 * n)
        place(people, k, x, 0.065, z, angle, 0.021, 0.03, 0.02)
        place(heads, k, x, 0.088, z, angle, 0.016, 0.017, 0.016)
        const u = q.x - p.x,
          v = q.z - p.z
        for (let h = 0; h < 2; h++) {
          const sway = (h ? 1 : -1) * 0.008 * Math.sin(now * 11 + person.id)
          place(
            legs,
            k * 2 + h,
            x + u * sway - v * (h ? 1 : -1) * 0.006,
            0.04,
            z + v * sway + u * (h ? 1 : -1) * 0.006,
            angle,
            0.009,
            0.026,
            0.009,
          )
        }
      }
    }
    for (const model of models)
      if (model.visible && model.count) {
        model.instanceMatrix.needsUpdate = true
        if (model.instanceColor) model.instanceColor.needsUpdate = true
      }
  }
  update(0)
  return {
    root,
    motion,
    update,
    sample: () => bodies.instanceMatrix.array.slice(12, 15).join(','),
    discard() {
      lightsAt.lenses.geometry.dispose()
      for (const a of models) a.geometry.dispose()
    },
  }
}

// Recompute continuous water spans on network changes, including edits across chunk boundaries.
function addCables(b: Batch, c: City) {
  const color = '#c94d2c'
  for (const [dx, dz] of [
    [1, 0],
    [0, 1],
  ]) {
    const span = (x: number, z: number) =>
      c.lots[x + ',' + z]?.kind === 'road' && !c.lots[x + ',' + z].part && shore(x, z, c.seed) < 1.2
    for (const { x, z } of Object.values(c.lots)) {
      if (!span(x, z) || span(x - dx, z - dz)) continue
      let length = 1
      while (span(x + dx * length, z + dz * length)) length++
      if (length < 5) continue
      const margin = Math.max(1, Math.round(length * 0.17)),
        width = length - 2 * margin
      const h = Math.min(1.94, 0.58 + length * 0.085)
      const at = (u: number, y: number, v: number) =>
        new T.Vector3(x + (u - 0.5) * dx + v * dz, y, z + (u - 0.5) * dz + v * dx)
      const y = (i: number) => {
        const t = Math.min(i, length - i)
        return t < margin
          ? 0.13 + ((h - 0.13) * t) / margin
          : 0.24 + (h - 0.24) * (1 - (2 * (t - margin)) / width) ** 2
      }
      for (const sign of [-0.44, 0.44]) {
        for (let i = 0; i < length; i++) {
          b.beam(at(i, y(i), sign), at(i + 1, y(i + 1), sign), 0.041, color)
          b.beam(at(i + 0.5, 0.05, sign), at(i + 0.5, (y(i) + y(i + 1)) * 0.5, sign), 0.019, color)
        }
        for (const i of [margin, length - margin])
          b.beam(at(i, -0.16, sign), at(i, h + 0.21, sign), 0.104, color)
      }
      for (const i of [margin, length - margin])
        for (const v of [h * 0.72, h]) b.beam(at(i, v, -0.44), at(i, v, 0.44), 0.09, color)
    }
  }
}
