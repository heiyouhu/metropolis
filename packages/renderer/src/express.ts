import * as T from 'three'
import {
  layout,
  projects,
  shore,
  tileKey,
  type City,
  type Layout,
  type Waypoint,
} from '@metro/simulation'
import { Batch, disposeBatch, type Palette } from './batch'

// All strips share a single indexed surface, including shoulders, soffits,
// edge barriers and paint. Ramp offsets are already in their center line.
export function pavement(plans: Layout[], furniture?: Batch, city?: City) {
  const vertices: number[] = [],
    illumination: number[] = [],
    colors: number[] = [],
    indices: number[] = []
  for (const plan of plans)
    for (const { points: p, ramp, closed } of plan.strips) {
      const width = ramp ? 0.125 : 0.365
      let length = 0
      const frames = p.map((v, i) => {
        const a = p[i - 1] ?? v,
          b = p[i + 1] ?? v,
          dx = b.x - a.x,
          dz = b.z - a.z,
          d = Math.hypot(dx, dz) || 1
        length += Math.hypot(v.x - a.x, v.z - a.z)
        const y = 0.033 + (v.rise ?? 0) + (ramp ? 0.002 : 0)
        return { x: v.x, y, z: v.z, nx: -dz / d, nz: dx / d, length }
      })
      // Bake a longitudinal light profile once, including the sloped decks.
      const lamps: number[] = []
      for (const v of frames) {
        if (v.length - (lamps.at(-1) ?? 0) < (ramp ? 1.56 : 2.15) || v.length > length - 0.55) continue
        if (plan.strips.length === 10 && !ramp && Math.abs(v.length - 7) < 0.68) continue
        lamps.push(v.length)
      }
      let j = 0
      const falloff = frames.map((v) => {
        while (j + 1 < lamps.length && v.length > (lamps[j] + lamps[j + 1]) * 0.5) j++
        const d = (v.length - lamps[j]) / (ramp ? 0.44 : 0.65)
        return lamps.length ? Math.exp(-d * d) : 0
      })
      const joins = plan.ports.slice(1, -1)
      const cut =
        plan.strips.length === 1 && joins.length
          ? frames.map((v) => joins.some((g) => Math.hypot(v.x - g.x, v.z - g.z) < 0.55))
          : null
      function band(l: number, r: number, h: number, k: number, tint: string, dash = false, trim = 0) {
        const c = new T.Color(tint)
        const start = vertices.length / 3
        for (const [i, v] of frames.entries()) {
          vertices.push(
            v.x + v.nx * l,
            v.y + h,
            v.z + v.nz * l,
            v.x + v.nx * r,
            v.y + k,
            v.z + v.nz * r,
          )
          colors.push(c.r, c.g, c.b, c.r, c.g, c.b)
          const light = h < 0 || k < 0 ? 0 : falloff[i]
          illumination.push(light, light)
          if (!i || v.length < trim || v.length > length - trim || (dash && v.length % 0.43 > 0.22))
            continue
          if (cut?.[i] && (trim || h > 0)) continue
          // Leave gaps in the parapet and edge lines at all eight merge noses.
          if (!ramp && plan.strips.length === 10 && trim) {
            const u = Math.abs(v.length - 7)
            if ((u > 0.84 && u < 1.78) || (u > 4.5 && u < 6.16)) continue
          }
          const j = start + 2 * i
          indices.push(j - 2, j - 1, j, j, j - 1, j + 1)
        }
      }
      band(-width, width, 0, 0, closed ? '#753c32' : ramp ? '#44484a' : '#393e42')
      if (closed && furniture) {
        for (const v of [frames[12], frames.at(-13)!]) {
          for (let i = -2; i <= 2; i++)
            furniture.add(
              v.x + v.nx * i * 0.045,
              v.y,
              v.z + v.nz * i * 0.045,
              0.045,
              0.068,
              0.022,
              i % 2 ? '#ffffff' : '#ec523c',
              furniture.m.glow,
              'box',
              Math.atan2(-v.nz, v.nx),
            )
        }
      }
      if (!furniture) continue
      if (ramp && plan.strips.length === 1) {
        for (let i = 12; i < frames.length - 8; i += 19) {
          const v = frames[i],
            a = Math.atan2(v.nx, v.nz)
          const arrow = (x: number, z: number) =>
            new T.Vector3(v.x + x * v.nz + z * v.nx, v.y + 0.009, v.z - x * v.nx + z * v.nz)
          for (const side of [-1, 1])
            furniture.beam(arrow(-0.034, 0.046 * side), arrow(0.034, 0), 0.014, '#fcf5d7')
          furniture.add(
            v.x - v.nz * 0.06,
            v.y + 0.004,
            v.z + v.nx * 0.06,
            0.146,
            0.01,
            0.017,
            '#fcf5d7',
            undefined,
            'box',
            a,
          )
        }
      }
      const trim = ramp ? 0.68 : 0.45
      band(-width, width, -0.064, -0.064, '#797f81')
      if (!ramp) band(-0.015, 0.015, 0.003, 0.003, '#ecb455')
      for (const s of [-1, 1]) {
        const w = width * s
        band(w, w, -0.064, 0.028, '#959a97', false, trim)
        band(w, w - s * 0.021, 0.028, 0.028, '#ece9d8', false, trim)
        band(w - s * 0.021, w - s * 0.021, 0.028, 0, '#7f898d', false, trim)
        band(w - s * 0.045, w - s * 0.055, 0.002, 0.002, '#f8f5e8', false, trim)
        if (!ramp) {
          band(0.167 * s, 0.177 * s, 0.002, 0.002, '#f5f6f0', true, trim)
          for (const lane of [0.108, 0.239])
            for (const tire of [-0.031, 0.031])
              band((lane + tire - 0.012) * s, (lane + tire + 0.012) * s, 0.001, 0.001, '#34393e')
        }
      }
      let lastPier = -0.6,
        lamp = 0
      for (const v of frames) {
        const { x, y, z, nx, nz } = v
        if (
          v.length - lastPier > (ramp ? 1.16 : 1.55) &&
          v.length < length - 0.65 &&
          (y > 0.14 || shore(x, z, city!.seed) < 1)
        ) {
          if (city!.lots[tileKey(v)]?.under) continue
          if (ramp && (v.length < 0.65 || v.length > length - 0.65)) continue
          if (
            plan.strips.length === 10 &&
            Math.hypot(x - plan.ports[0].x - 7, z - plan.ports[0].z) < 0.78
          )
            continue
          lastPier = v.length
          const angle = Math.atan2(-nz, nx)
          furniture.add(
            x,
            -1,
            z,
            ramp ? 0.105 : 0.31,
            y + 0.88,
            0.115,
            '#9a9e99',
            undefined,
            'box',
            angle,
          )
          furniture.add(
            x,
            y - 0.14,
            z,
            ramp ? 0.2 : 0.62,
            0.08,
            0.135,
            '#c1c2bd',
            undefined,
            'box',
            angle,
          )
        }
        if (v.length >= lamps[lamp]) {
          lamp++
          if (cut && joins.some((g) => Math.hypot(v.x - g.x, v.z - g.z) < 0.55)) continue
          if (ramp) {
            furniture.add(x + nx * 0.115, y, z + nz * 0.115, 0.013, 0.195, 0.013, '#53575d')
            furniture.add(
              x + nx * 0.115,
              y + 0.195,
              z + nz * 0.115,
              0.033,
              0.017,
              0.033,
              '#ffe6b8',
              furniture.m.glow,
            )
            continue
          }
          const angle = Math.atan2(-nz, nx)
          furniture.add(x, y, z, 0.02, 0.35, 0.02, '#555d61')
          furniture.add(x, y + 0.35, z, 0.28, 0.012, 0.016, '#6c757a', undefined, 'box', angle)
          for (const s of [-0.126, 0.126])
            furniture.add(
              x + nx * s,
              y + 0.338,
              z + nz * s,
              0.077,
              0.016,
              0.033,
              '#fff1cb',
              furniture.m.glow,
              'box',
              angle,
            )
        }
      }
    }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  if (furniture) geo.setAttribute('lamp', new T.Float32BufferAttribute(illumination, 1))
  geo.setIndex(indices)
  if (furniture) geo.computeVertexNormals()
  return geo
}

export function expressways(c: City, m: Palette) {
  const b = new Batch(m)
  const plans = projects(c).map(([, p]) => layout(p.design))
  for (const plan of plans)
    if (plan.strips.length === 10) {
      const cx = plan.ports[0].x + 7,
        cz = plan.ports[0].z
      // Planted islands and direction signs on the four approaches.
      for (let r = 0; r < 4; r++) {
        const theta = (r * Math.PI) / 2,
          u = Math.cos(theta),
          v = Math.sin(theta)
        const add = (a: number, h: number, t: number, w: number, y: number, d: number, color: string) =>
          b.add(cx + u * a - v * t, h, cz + v * a + u * t, w, y, d, color, m.solid, 'box', -theta)
        for (const s of [-1, 1]) add(-6.47, 0, 0.41 * s, 0.022, 0.344, 0.022, '#858b87')
        add(-6.47, 0.344, 0, 0.023, 0.023, 0.87, '#b2b7ad')
        add(-6.49, 0.327, 0.17, 0.019, 0.17, 0.37, '#f4f4e5')
        add(-6.5, 0.338, 0.17, 0.012, 0.148, 0.35, '#126653')
        for (const t of [0.078, 0.2, 0.25])
          add(-6.51, 0.417, t, 0.01, 0.012, t === 0.25 ? 0.06 : 0.087, '#efeede')
        for (let j = 0; j < 6; j++) {
          const a = 1 + Math.sin(j * 2.4) * 0.31,
            t = 1 + Math.cos(j * 2.4) * 0.31
          b.tree(
            cx + u * a - v * t,
            0,
            cz + v * a + u * t,
            0.12 + (j % 3) * 0.033,
            0.49 + 0.093 * j,
            true,
          )
        }
      }
    }
  const geo = pavement(plans, b, c)
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  mat.onBeforeCompile = (s) => {
    s.uniforms.dark = m.night
    s.uniforms.wet = m.wetness
    s.vertexShader =
      'attribute float lamp;varying float glow;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n glow=lamp;')
    s.fragmentShader =
      'varying float glow;uniform float dark,wet;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
      totalEmissiveRadiance+=dark*(.23+glow)*vec3(1.,.81,.57)*(.015+.82*diffuseColor.rgb);
      totalEmissiveRadiance+=wet*rim*vec3(.10,.18,.23);
    `,
      )
  }
  const deck = new T.Mesh(geo, mat)
  deck.castShadow = deck.receiveShadow = true
  const root = b.finish()
  if (plans.length) root.add(deck)
  return {
    root,
    dispose() {
      geo.dispose()
      mat.dispose()
      disposeBatch(root)
    },
  }
}

// Sample offset lane centers with cubic Hermite interpolation. Ramps already
// have an offset, so their transition points inherit the through-road tangent.
export function drive(p: Waypoint[], pos: number, offset: number) {
  const i = Math.floor(pos),
    t = pos - i
  function at(j: number) {
    const v = p[j],
      a = p[j - 1] ?? v,
      b = p[j + 1] ?? v
    let dx = b.x - a.x,
      dz = b.z - a.z
    if (!v.ramp) {
      if (a.ramp || (!a.project && v.project)) {
        dx = b.x - v.x
        dz = b.z - v.z
      }
      if (b.ramp || (!b.project && v.project)) {
        dx = v.x - a.x
        dz = v.z - a.z
      }
    }
    const d = Math.hypot(dx, dz) || 1
    const w = v.ramp ? 0 : offset
    return { x: v.x - (dz * w) / d, z: v.z + (dx * w) / d, dx: dx / d, dz: dz / d, y: v.rise ?? 0 }
  }
  const a = at(i),
    b = at(i + 1),
    d = Math.hypot(b.x - a.x, b.z - a.z)
  const f = t * t * (3 - 2 * t),
    g = t * (1 - t) * (1 - t) * d,
    h = (t - 1) * t * t * d
  const tangent = (x: number, y: number, u: number, v: number) =>
    6 * t * (1 - t) * (y - x) + d * ((1 - t) * (1 - 3 * t) * u + t * (3 * t - 2) * v)
  return {
    x: a.x + (b.x - a.x) * f + g * a.dx + h * b.dx,
    z: a.z + (b.z - a.z) * f + g * a.dz + h * b.dz,
    angle: Math.atan2(-tangent(a.z, b.z, a.dz, b.dz), tangent(a.x, b.x, a.dx, b.dx)),
    rise: a.y + (b.y - a.y) * t,
    pitch: Math.atan2(b.y - a.y, d),
  }
}
