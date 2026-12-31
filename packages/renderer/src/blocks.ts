import * as T from 'three'
import { hash, height, key, neighbors, shore, type City, type Lot, type Kind } from '@metro/simulation'
import { infill } from './architecture'
import { Batch } from './batch'
const color: Partial<Record<Kind, string>> = {
  power: '#df8f33',
  water: '#42acca',
  police: '#346dc2',
  fire: '#ed5138',
  hospital: '#f4f8f8',
  school: '#eeb350',
  metro: '#138fa5',
  bus: '#e19626',
  rail: '#41606b',
}
export function building(b: Batch, l: Lot) {
  const { x, z, level, kind } = l,
    r = (n: number) => hash(x, z, n),
    { glass, wall, solid } = b.m
  const box = (
    u: number,
    y: number,
    v: number,
    w: number,
    h: number,
    d: number,
    c: string,
    m: T.Material = solid,
    fine = false,
  ) => b.add(x + u, y, z + v, w, h, d, c, m, 'box', 0, fine)
  const cyl = (u: number, y: number, v: number, w: number, h: number, c: string) =>
    b.add(x + u, y, z + v, w, h, w, c, solid, 'round')
  const lawn = kind === 'home' || kind === 'park'
  box(0, -0.11, 0, 1, 0.123, 1, lawn ? '#9eb662' : '#b4b4ab')
  box(0, 0.014, 0, 0.976, 0.005, 0.97, lawn ? '#82a34d' : '#ccccc5')
  const custom = infill(b, l)
  if (custom !== null) {
    b.add(x, 0.023, z, 1.38, 0.001, 1.38, 'white', b.m.ao, 'plane')
    return custom
  }
  if (kind === 'park') {
    for (const rot of [-0.78, 0.78]) b.add(x, 0.02, z, 0.075, 0.007, 1.32, '#e9d5ae', solid, 'box', rot)
    cyl(0, 0.02, 0, 0.38, 0.035, '#e6e2ce')
    cyl(0, 0.055, 0, 0.32, 0.014, '#4ebbc4')
    cyl(0, 0.06, 0, 0.047, 0.097, '#ceeaf5')
    for (let i = 0; i < 10; i++) {
      const t = i * 0.628,
        radius = 0.32 + r(i + 5) * 0.13
      b.tree(
        x + Math.sin(t) * radius,
        0.02,
        z + Math.cos(t) * radius,
        0.18 + r(i) * 0.24,
        r(i + 3),
        true,
      )
    }
    return 0.36
  }
  b.add(x, 0.023, z, 1.35, 0.001, 1.35, 'white', b.m.ao, 'plane')
  const rim = '#edece1',
    trim = '#57646b'
  function roof(u: number, y: number, v: number, w: number, d: number) {
    box(u, y, v, w + 0.022, 0.026, d + 0.022, rim)
    box(u, y + 0.026, v, w - 0.044, 0.01, d - 0.044, '#92989a')
    box(u - 0.043, y + 0.035, v - 0.05, w * 0.34, 0.065, d * 0.32, '#e0ddd6', solid, true)
    for (let i = 0; i < 3; i++) {
      box(u - w * 0.27 + i * 0.09, y + 0.036, v + d * 0.22, 0.076, 0.046, 0.092, '#c6cac9', solid, true)
      box(u - w * 0.27 + i * 0.09, y + 0.082, v + d * 0.22, 0.053, 0.005, 0.065, trim, solid, true)
    }
  }
  if (kind === 'monument') {
    cyl(0, 0.02, 0, 0.72, 0.13, rim)
    cyl(0, 0.15, 0, 0.185, 2.8, rim)
    for (let i = 0; i < 6; i++)
      b.beam(
        new T.Vector3(x + 0.32 * Math.cos(i * 1.047), 0.14, z + 0.32 * Math.sin(i * 1.047)),
        new T.Vector3(x, 1.8, z),
        0.055,
        rim,
      )
    cyl(0, 2.7, 0, 0.5, 0.08, '#dd5633')
    cyl(0, 2.78, 0, 0.55, 0.13, '#2c4758')
    cyl(0, 2.91, 0, 0.61, 0.05, rim)
    cyl(0, 2.96, 0, 0.33, 0.14, '#617882')
    cyl(0, 3.1, 0, 0.098, 0.4, rim)
    cyl(0, 3.5, 0, 0.038, 0.6, '#d55733')
    return 4.1
  }
  if (kind === 'plant' || kind === 'power' || kind === 'water') {
    box(-0.14, 0.02, 0.05, 0.57, 0.32, 0.7, '#b9b3a7', wall)
    for (let i = 0; i < 4; i++)
      box(-0.14, 0.34, -0.22 + i * 0.18, 0.61, 0.06, 0.155, i % 2 ? '#71828c' : '#bac1c6')
    for (let i = 0; i < 2; i++) {
      const v = i * 0.34 - 0.13
      cyl(0.295, 0.02, v, 0.25, 0.28, '#e4dfd2')
      cyl(0.295, 0.28, v, 0.24, 0.05, color[kind] ?? trim)
      if (kind !== 'water')
        for (let j = 0; j < 5; j++)
          cyl(0.295, 0.33 + j * 0.113, v, 0.084, 0.115, j % 2 ? rim : '#b95337')
    }
    return 0.91
  }
  b.tree(x - 0.41, 0.025, z + 0.35, 0.24 + r(7) * 0.13, r(11), true)
  b.tree(x + 0.39, 0.025, z - 0.37, 0.25, r(32), true)
  if (kind === 'home' && level === 1 && r(9) > 0.21) {
    for (let i = 0; i < 2; i++) {
      const u = -0.201 + 0.404 * i,
        h = r(5 + i) < 0.45 ? 0.14 : 0.23
      box(u, 0.02, 0.28, 0.19, 0.006, 0.37, '#d3d0c3')
      box(u, 0.02, -0.062, 0.33, h, 0.49, r(i) > 0.5 ? '#ffeed8' : '#ecd6ae', wall)
      const c = ['#913e2d', '#a96645', '#5c636c', '#474c55', '#b65939'][Math.floor(r(i + 16) * 5)]
      for (let j = 0; j < 2; j++) {
        const m = box(u + (j ? 1 : -1) * 0.093, h + 0.053, -0.062, 0.227, 0.032, 0.55, c)
        m.multiply(new T.Matrix4().makeScale(1 / 0.227, 1 / 0.032, 1 / 0.55))
          .multiply(new T.Matrix4().makeRotationZ(j ? -0.55 : 0.55))
          .scale(new T.Vector3(0.227, 0.032, 0.55))
      }
      box(u + 0.084, h + 0.05, -0.19, 0.05, 0.104, 0.056, '#dbc6ac')
      box(u, 0.02, 0.187, 0.092, 0.1, 0.02, trim)
    }
    return 0.38
  }
  if (kind === 'bus' || kind === 'rail' || kind === 'metro') {
    for (let i = 0; i < 3; i++) {
      box(-0.26 + i * 0.26, 0.02, 0, 0.06, 0.2, 0.46, trim)
      box(-0.26 + i * 0.26, 0.22, 0, 0.245, 0.039, 0.76, color[kind]!)
    }
    box(0, 0.26, 0.22, 0.8, 0.036, 0.08, rim)
    return 0.3
  }
  const civic = color[kind]
  const h = civic
    ? 0.48
    : level === 1
      ? 0.31 + r(1) * 0.28
      : level === 2
        ? 0.61 + r(3) * 0.74
        : 1.25 + Math.pow(r(4), 1.25) * 2.55
  const w = 0.48 + 0.23 * r(6),
    d = 0.43 + r(7) * 0.25
  const glazed = kind === 'office' || (kind === 'shop' && level >= 2)
  const palette = glazed
    ? ['#89bbd2', '#a1c9cc', '#588aa8', '#cfdae0', '#688596']
    : ['#fcf6e9', '#dfc7ac', '#ffffff', '#b6c4ce', '#f3e2cb', '#cfac87']
  const tint = palette[Math.floor(r(22) * palette.length)]
  const mat = glazed ? glass : wall
  box(0, 0.02, 0, 0.827, 0.14, 0.79, '#bbcccd', glass)
  box(0, 0.16, 0, 0.855, 0.04, 0.81, civic ?? rim)
  box(0, 0.2, 0, w, h - 0.2, d, tint, mat)
  if (kind === 'hospital') {
    for (const [w, d] of [
      [0.08, 0.31],
      [0.31, 0.08],
    ])
      box(0, h + 0.12, 0, w, 0.02, d, '#e83c35')
  }
  if (level >= 2 || civic) {
    if (r(18) < 0.47 || civic) {
      for (const j of [-1, 1])
        for (const k of [-1, 1])
          box(j * w * 0.48, 0.19, k * d * 0.48, 0.048, h - 0.18, 0.05, r(8) > 0.42 ? rim : trim)
    } else
      for (let i = 0.34; i < h; i += glazed ? 0.45 : 0.229)
        box(0, i, 0, w + 0.031, 0.022, d + 0.036, rim)
    box(w * 0.39, 0.19, d * 0.36, w * 0.38, (h - 0.18) * 0.72, d * 0.45, '#e4e4da', wall)
  }
  roof(0, h, 0, w, d)
  if (level === 3 && r(21) > 0.44) {
    box(0, h + 0.04, 0, w * 0.77, 0.23, d * 0.75, tint, mat)
    roof(0, h + 0.27, 0, w * 0.77, d * 0.75)
    if (r(17) > 0.55) cyl(0, h + 0.32, 0, 0.024, 0.44, trim)
    return h + 0.38
  }
  return h + 0.09
}
export function street(b: Batch, l: Lot, c: City) {
  const { x, z } = l
  if (l.deck) {
    const y = l.deck * 0.44
    b.add(x, 0, z, 0.21, y - 0.08, 0.21, '#959996')
    b.add(x, y - 0.09, z, 0.83, 0.1, 0.83, '#b5b7b3')
    b.add(x, y + 0.01, z, 0.83, 0.02, 0.83, '#414548')
    return
  }
  const mask = l.ports
    ? 15
    : neighbors(l).reduce(
        (m, p, i) =>
          c.lots[key(p)]?.kind === 'road' && !c.lots[key(p)].part && !c.lots[key(p)].deck
            ? m | (1 << i)
            : m,
        0,
      )
  const bridge = shore(x, z, c.seed) < 1.2,
    fly = l.mode === 'flyover'
  const horizontal = fly ? (l.dir ?? 0) % 2 === 0 : !!(mask & 5)
  const axis = (u: number, y: number, v: number, w: number, h: number, d: number, tint: string) =>
    b.add(
      x + (horizontal ? u : v),
      y,
      z + (horizontal ? v : u),
      horizontal ? w : d,
      h,
      horizontal ? d : w,
      tint,
    )
  b.pavement(x, 0.024, z, mask, l.mode === 'tunnel')
  if (l.mode === 'boulevard' && (mask === 5 || mask === 10)) {
    axis(0, 0.027, 0, 1, 0.013, 0.113, '#c9c3ae')
    axis(0, 0.04, 0, 1, 0.011, 0.09, '#678440')
    for (const offset of [-0.31, 0, 0.31])
      b.tree(
        x + (horizontal ? offset : 0),
        0.051,
        z + (horizontal ? 0 : offset),
        0.165,
        hash(x, z, 32),
        true,
      )
  }
  if (fly) {
    b.pavement(x, 0.28, z, horizontal ? 5 : 10)
    axis(0, 0.218, 0, 1, 0.06, 0.77, '#999893')
    for (const side of [-1, 1]) axis(0, 0, side * 0.39, 0.22, 0.22, 0.062, '#8b939b')
    for (const sign of [-1, 1]) {
      const n = c.lots[key({ x: x + (horizontal ? sign : 0), z: z + (horizontal ? 0 : sign) })]
      if (n?.mode === 'flyover' || n?.kind !== 'road') continue
      const ramp = b.pavement(n.x, 0.023, n.z, horizontal ? 5 : 10)
      ramp.compose(
        new T.Vector3(n.x, 0.153, n.z),
        new T.Quaternion().setFromAxisAngle(
          new T.Vector3(horizontal ? 0 : 1, 0, horizontal ? 1 : 0),
          (horizontal ? -1 : 1) * sign * 0.25,
        ),
        new T.Vector3(horizontal ? 1.03 : 1, 1, horizontal ? 1 : 1.03),
      )
    }
  }
  if (bridge || fly) {
    const y = fly ? 0.28 : 0.025
    if (bridge) {
      axis(0, -0.11, 0, 1, 0.132, 0.96, '#adaca5')
      axis(0, -1, 0, 0.21, 0.9, 0.72, '#858586')
    }
    for (const sign of [-1, 1]) axis(0, y, 0.43 * sign, 1, 0.055, 0.037, '#efede5')
  } else {
    if (mask === 5 || mask === 10)
      for (const sign of [-1, 1]) {
        if (hash(x, z, 10 + sign) > 0.3)
          b.tree(
            x + (horizontal ? 0 : sign * 0.421),
            0.026,
            z + (horizontal ? sign * 0.421 : 0),
            0.204,
            hash(x, z, 17 + sign),
            true,
          )
        axis(0.37, 0.026, sign * 0.417, 0.014, 0.211, 0.014, '#4e5354')
        b.add(
          x + (horizontal ? 0.37 : sign * 0.38),
          0.238,
          z + (horizontal ? sign * 0.38 : 0.37),
          horizontal ? 0.024 : 0.097,
          0.018,
          horizontal ? 0.097 : 0.024,
          '#fff1bd',
          b.m.glow,
        )
        b.add(
          x + (horizontal ? 0.35 : sign * 0.25),
          0.033,
          z + (horizontal ? sign * 0.25 : 0.35),
          0.92,
          0.001,
          0.92,
          'white',
          b.m.pool,
          'plane',
        )
      }
    if (l.mode === 'tunnel' && height(x, z, c.seed) < 0.32) {
      for (const side of [-1, 1]) axis(0, 0.02, side * 0.415, 0.92, 0.34, 0.079, '#686a70')
      axis(0, 0.36, 0, 0.94, 0.09, 0.92, '#898a85')
      axis(0, 0.454, 0, 0.94, 0.018, 0.78, '#709451')
    }
    if (l.mode === 'oneway') {
      const angle = ((l.dir ?? 0) * Math.PI) / 2
      for (const s of [-1, 1])
        b.add(
          x - Math.sin(angle) * s * 0.055,
          0.031,
          z + Math.cos(angle) * s * 0.055,
          0.18,
          0.004,
          0.027,
          'white',
          undefined,
          'box',
          -angle + s * 0.6,
        )
    }
    if (l.mode === 'highway' && !l.ports) axis(0, 0.026, 0, 1, 0.046, 0.043, '#c0bdb2')
  }
}
export function grove(b: Batch, c: City, x: number, z: number) {
  const r = (i: number) => hash(x, z, i + c.seed)
  if (shore(x, z, c.seed) < 0.5) return
  const edge = Math.max(Math.abs(x), Math.abs(z)),
    rural = edge > 16 || x > 9
  if (!rural && r(43) < 0.39) return
  if (!rural && r(79) > 0.51) {
    for (let t = 0; t < 5; t++) {
      const u = x + (r(70 + t) - 0.5) * 0.62,
        v = z + (r(84 + t) - 0.5) * 0.58
      b.tree(u, height(u, v, c.seed) - 0.008, v, 0.064 + r(101 + t) * 0.105, r(87 + t), true)
    }
  }
  for (let i = 0; i < (rural ? 4 : 2); i++) {
    const u = x + r(3 * i) - 0.5,
      v = z + r(3 * i + 1) - 0.5,
      y = height(u, v, c.seed)
    if (y < -0.04 || y > 5.9 || r(i + 28) < (rural ? 0.24 : 0.5)) continue
    b.tree(u, y - 0.027, v, (rural ? 0.24 : 0.17) + r(i + 40) * 0.37, r(3 * i + 2))
  }
}
