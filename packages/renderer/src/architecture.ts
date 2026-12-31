import * as T from 'three'
import { hash, type Lot } from '@metro/simulation'
import type { Batch } from './batch'

const chalk = '#e4e1d5',
  steel = '#445866',
  copper = '#a88662'
export function infill(b: Batch, l: Lot) {
  const { x, z, kind, level } = l,
    r = (s: number) => hash(x, z, s)
  const { glass, wall, solid } = b.m
  const box = (
    a: number,
    y: number,
    v: number,
    w: number,
    h: number,
    d: number,
    c: string,
    m: T.Material = solid,
    detail = false,
  ) => b.add(x + a, y, z + v, w, h, d, c, m, 'box', 0, detail)
  const ring = (y: number, w: number, h: number, c: string, m: T.Material = solid) =>
    b.add(x, y, z, w, h, w, c, m, m === glass ? 'drum' : 'round')
  const unit = Math.floor(r(83) * 6)
  const trim = r(37) > 0.48 ? steel : chalk
  const trees = () => {
    for (const k of [-1, 1])
      b.tree(x + 0.39 * k, 0.023, z - 0.365 * k, 0.19 + r(42) * 0.1, r(31 + k), true)
  }
  function equipment(a: number, y: number, v: number, d = 0.17) {
    box(a, y, v, d, 0.065, d, steel)
    for (let j = 0; j < 4; j++)
      box(a, y + 0.065, v + d * (j - 1.5) * 0.22, d * 0.94, 0.007, d * 0.12, '#b8c5c6', solid, true)
  }
  function panels(a: number, y: number, v: number) {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        box(a + i * 0.086, y, v + j * 0.059, 0.079, 0.009, 0.053, '#304b61', solid, true)
  }
  function entrance() {
    box(0, 0.023, 0, 0.812, 0.138, 0.758, '#a6b5b7', glass)
    box(0, 0.16, 0, 0.841, 0.033, 0.789, trim)
    for (const u of [-0.33, -0.22, 0.22, 0.33])
      box(u, 0.023, 0.39, 0.017, 0.14, 0.022, chalk, solid, true)
    box(0, 0.111, 0.409, 0.32, 0.017, 0.129, copper, solid, true)
  }
  if (kind === 'park' && unit <= 1) {
    box(0, 0.023, 0, 0.88, 0.01, 0.56, '#497964')
    box(0, 0.034, 0, 0.68, 0.005, 0.376, '#587c9b')
    for (const v of [-0.19, -0.132, 0.132, 0.19]) box(0, 0.039, v, 0.68, 0.004, 0.009, chalk)
    for (const u of [-0.34, -0.172, 0.172, 0.34]) box(u, 0.039, 0, 0.01, 0.004, 0.382, chalk)
    box(0, 0.04, 0, 0.01, 0.05, 0.44, '#d0d2c6')
    for (const sign of [-1, 1])
      for (let t = -1; t <= 1; t++) b.tree(x + 0.32 * t, 0.02, z + sign * 0.38, 0.21, r(t + 8), true)
    return 0.32
  }
  if (kind === 'plant' && unit < 4) {
    box(-0.08, 0.02, -0.12, 0.69, 0.283, 0.54, '#bf9a77', wall)
    box(-0.08, 0.304, -0.12, 0.72, 0.027, 0.573, '#b6c0bd')
    for (let j = 0; j < 5; j++) {
      box(-0.359 + j * 0.14, 0.328, -0.12, 0.109, 0.034, 0.55, '#dddacf')
      box(-0.359 + j * 0.14, 0.331, -0.12, 0.033, 0.04, 0.54, '#7594a2')
    }
    for (let i = 0; i < 3; i++) {
      box(-0.31 + i * 0.224, 0.031, 0.161, 0.147, 0.144, 0.029, steel)
      for (let j = 0; j < 5; j++)
        box(-0.31 + i * 0.224, 0.052 + 0.023 * j, 0.177, 0.138, 0.01, 0.007, '#919c9e', solid, true)
      box(-0.31 + i * 0.224, 0.032, 0.315, 0.124, 0.104, 0.22, ['#853e2c', '#42647b', '#c6a55c'][i])
    }
    for (let i = 0; i < 3; i++) {
      b.add(x + 0.36, 0.02, z - 0.287 + 0.184 * i, 0.16, 0.4, 0.16, '#bec5bc', solid, 'round')
      b.add(x + 0.36, 0.419, z - 0.287 + 0.184 * i, 0.17, 0.023, 0.17, steel, solid, 'round')
    }
    return 0.45
  }
  if (kind === 'home' && level === 1 && unit < 3) {
    if (unit === 0) {
      // Two cantilevered volumes with a sheltered terrace.
      box(-0.07, 0.02, -0.04, 0.62, 0.128, 0.51, '#bcbbaf', glass)
      box(0.03, 0.15, -0.08, 0.65, 0.14, 0.406, chalk, wall)
      for (const y of [0.148, 0.295]) box(0.026, y, -0.06, 0.717, 0.024, 0.48, chalk)
      box(0.184, 0.024, -0.04, 0.121, 0.315, 0.492, '#aa7759')
      panels(-0.09, 0.321, -0.06)
      box(0.05, 0.023, 0.312, 0.49, 0.012, 0.165, '#ede6d2')
      box(0.05, 0.035, 0.312, 0.449, 0.006, 0.133, '#4caeb3')
    } else {
      for (let i = -1; i <= 1; i++) {
        const u = i * 0.264,
          h = 0.24 + 0.058 * Math.round(r(50 + i))
        box(u, 0.02, -0.035, 0.254, h, 0.508, ['#d0a48a', '#f5ecca', '#bba08a'][i + 1], wall)
        box(u, h + 0.021, -0.035, 0.263, 0.052, 0.535, '#424e5a')
        box(u, h + 0.073, -0.03, 0.234, 0.022, 0.384, '#6e767d')
        box(u, 0.021, 0.248, 0.081, 0.105, 0.061, steel)
        box(u, 0.128, 0.268, 0.115, 0.012, 0.094, chalk)
        box(u, 0.02, 0.373, 0.091, 0.004, 0.184, '#d7cdb5')
      }
    }
    trees()
    return 0.391
  }
  if (kind === 'shop' && level === 1 && unit <= 3) {
    box(0, 0.021, -0.095, 0.824, 0.22, 0.57, '#dad8ce', glass)
    box(0, 0.236, -0.095, 0.842, 0.06, 0.596, ['#ad4836', '#3d7d7a', '#b19055', '#3c5775'][unit])
    box(0, 0.293, -0.095, 0.854, 0.015, 0.605, chalk)
    equipment(0.23, 0.31, -0.2)
    panels(-0.18, 0.31, -0.11)
    for (let j = 0; j < 8; j++)
      box(-0.35 + j * 0.1, 0.164, 0.221, 0.099, 0.025, 0.116, j % 2 ? chalk : '#b5553d')
    for (let i = -2; i < 3; i++) box(0.15 * i, 0.021, 0.364, 0.009, 0.006, 0.18, chalk, solid, true)
    return 0.39
  }
  // Split-level apartment wings around a recessed lift core. The setbacks
  // carry planted terraces; railings and screen battens disappear at distance.
  if (kind === 'home' && level >= 2 && (unit === 1 || unit === 4)) {
    entrance()
    trees()
    const floors = level === 2 ? 6 + Math.floor(r(14) * 3) : 13 + Math.floor(r(14) * 6)
    const height = 0.19 + floors * 0.129
    const facade = unit === 1 ? '#b17758' : '#dad1bc'
    box(0, 0.19, -0.087, 0.166, height - 0.06, 0.368, steel)
    box(0, 0.19, 0.129, 0.151, height - 0.144, 0.146, '#a7c5cd', glass)
    for (const side of [-1, 1]) {
      const count = floors - (side === 1 ? 2 : 0),
        top = 0.19 + count * 0.129
      const u = side * 0.192
      box(u, 0.19, 0, 0.243, top - 0.19, 0.472, facade, wall)
      box(u, 0.19, 0.235, 0.234, top - 0.19, 0.042, '#9cb5bb', glass)
      box(side * 0.317, 0.19, -0.04, 0.027, top - 0.15, 0.403, facade)
      for (let k = 0; k < count; k++) {
        const y = 0.19 + k * 0.129
        box(u, y, 0.276, 0.258, 0.015, 0.118, chalk)
        box(u, y + 0.016, 0.329, 0.257, 0.041, 0.011, '#688690', solid, true)
        box(u, y + 0.057, 0.329, 0.26, 0.006, 0.012, steel, solid, true)
        if (k % 3 === 0)
          box(u + side * 0.073, y + 0.026, 0.29, 0.082, 0.05, 0.04, '#52683b', solid, true)
        box(side * 0.331, y + 0.019, 0.016, 0.009, 0.083, 0.255, '#546974', solid, true)
      }
      box(u, top, 0, 0.276, 0.022, 0.546, chalk)
      box(u, top + 0.022, 0, 0.242, 0.007, 0.508, '#758267')
      b.tree(x + u, top + 0.03, z + 0.114, 0.106, r(side + 33), true)
      equipment(u, top + 0.03, -0.108, 0.115)
    }
    for (const side of [-1, 1])
      box(side * 0.074, 0.19, 0.21, 0.013, height - 0.12, 0.022, copper, solid, true)
    box(0, height + 0.122, -0.087, 0.19, 0.027, 0.39, chalk)
    return height + 0.19
  }
  if (kind === 'home' && level > 1 && unit !== 5) {
    const h = 0.75 + (level - 2) * 0.96 + r(4) * (level === 2 ? 0.45 : 1.32)
    entrance()
    trees()
    box(0, 0.19, 0, 0.646, h - 0.19, 0.486, unit % 2 ? '#f5ece1' : '#bbbfbd', wall)
    for (const k of [-1, 1]) {
      box(k * 0.281, 0.2, 0, 0.085, h - 0.19, 0.51, unit % 2 ? chalk : '#a37c58')
      box(k * 0.325, 0.21, -0.037, 0.028, h - 0.23, 0.265, '#9eadb5', glass)
      for (const t of [-1, 1])
        box(k * 0.344, 0.21, -0.037 + t * 0.116, 0.019, h - 0.2, 0.017, trim, solid, true)
      for (let y = 0.249; y < h - 0.08; y += 0.139) {
        box(k * 0.149, y, k * 0.268, 0.29, 0.018, 0.121, chalk)
        box(k * 0.149, y + 0.018, k * 0.321, 0.287, 0.049, 0.011, '#739299', solid, true)
        if (r(Math.floor(y * 77)) > 0.62)
          box(k * 0.22, y + 0.042, k * 0.287, 0.084, 0.05, 0.037, '#527645', solid, true)
      }
    }
    box(0, h, 0, 0.7, 0.03, 0.551, chalk)
    box(0, h + 0.03, 0, 0.624, 0.009, 0.49, '#848c86')
    box(0.13, h + 0.04, -0.07, 0.224, 0.091, 0.221, trim)
    panels(-0.143, h + 0.042, 0.029)
    return h + 0.14
  }
  if (kind !== 'shop' && kind !== 'office') return null
  if (level === 2 && unit <= 2) {
    trees()
    entrance()
    for (let i = 0; i < 3; i++) {
      const w = 0.766 - i * 0.125,
        v = -0.06 * i,
        y = 0.19 + i * 0.28
      box(0, y, v, w, 0.267, w * 0.79, '#c3b9a5', glass)
      box(0, y + 0.261, v, w + 0.034, 0.029, w * 0.79 + 0.04, chalk)
      box(0, y + 0.29, v + w * 0.36, w * 0.92, 0.053, 0.065, '#638648')
    }
    equipment(0.03, 1.04, -0.169)
    return 1.15
  }
  if (level < 3) return null
  const h = 1.55 + r(4) * 2.46,
    blue = ['#7eb3c6', '#84b5b7', '#659ab8', '#94b2c2', '#b7bfbd', '#677f9e'][unit]
  entrance()
  trees()
  // Staggered glass towers with a two-storey sky garden and recessed crown.
  if (unit === 2 && r(74) > 0.36) {
    const top = h * 1.16
    for (let i = 0; i < 3; i++) {
      const y = 0.19 + ((top - 0.19) * i) / 3,
        section = (top - 0.19) / 3
      const shift = (i - 1) * 0.041,
        w = 0.617 - i * 0.042
      box(shift, y, 0, w, section - 0.092, 0.586, '#79a3ad', glass)
      box(shift, y + section - 0.092, 0, w + 0.042, 0.024, 0.622, chalk)
      box(shift, y + section - 0.068, 0, w - 0.18, 0.068, 0.372, steel)
      for (const sign of [-1, 1]) {
        for (let n = -2; n <= 2; n++) {
          box(
            shift + w * n * 0.224,
            y,
            sign * 0.304,
            0.012,
            section - 0.072,
            0.023,
            '#decaa7',
            solid,
            true,
          )
          if (n % 2 === 0 && i < 2)
            box(
              shift + w * n * 0.16,
              y + section - 0.068,
              sign * 0.252,
              0.062,
              0.047,
              0.051,
              '#647c40',
              solid,
              true,
            )
        }
        box(shift + sign * w * 0.496, y, 0, 0.022, section, 0.61, '#cdd4d1', wall)
        for (let n = -2; n <= 2; n++)
          box(
            shift + sign * (w * 0.5 + 0.015),
            y,
            n * 0.111,
            0.014,
            section - 0.082,
            0.012,
            steel,
            solid,
            true,
          )
      }
    }
    box(0.04, top, 0, 0.304, 0.172, 0.367, '#677a83', glass)
    for (let i = 0; i < 5; i++) box(0.04, top + 0.04 * i, 0, 0.328, 0.013, 0.385, chalk, solid, true)
    equipment(0.057, top + 0.18, 0.071, 0.14)
    return top + 0.25
  }
  // Champagne aluminium fins, recessed glazing and a roof plant screen.
  if (unit === 2 || (unit === 0 && r(23) > 0.48)) {
    const top = h * (kind === 'office' ? 1.24 : 1),
      c = r(9) > 0.5 ? '#d3bc99' : '#a1aba8'
    box(0, 0.19, 0, 0.612, top - 0.19, 0.567, '#638998', glass)
    for (const side of [-1, 1]) {
      for (let i = -3; i <= 3; i++) {
        box(i * 0.098, 0.19, 0.29 * side, 0.013, top - 0.125, 0.042, c, solid, true)
        box(0.312 * side, 0.19, i * 0.089, 0.042, top - 0.125, 0.014, c, solid, true)
      }
      box(0.283 * side, 0.19, -0.294, 0.07, top - 0.09, 0.036, c)
    }
    for (let y = 0.33; y < top - 0.1; y += 0.57) box(0, y, 0, 0.633, 0.028, 0.59, '#4a5457')
    box(0, top, 0, 0.644, 0.058, 0.604, c)
    box(0, top + 0.058, 0, 0.48, 0.125, 0.418, steel)
    for (let j = 0; j < 4; j++) box(0, top + 0.079 + j * 0.03, 0, 0.516, 0.012, 0.441, c, solid, true)
    equipment(0.115, top + 0.185, 0.076)
    panels(-0.101, top + 0.186, -0.051)
    return top + 0.25
  }
  if (unit === 5 && r(62) > 0.32) {
    // Two offset office wings with a stone service spine and sky gardens.
    const roof = h * 1.13
    for (const side of [-1, 1]) {
      const y = roof * (side > 0 ? 0.74 : 1)
      box(
        side * 0.138,
        0.19,
        side * 0.067,
        0.283,
        y - 0.19,
        0.455,
        side > 0 ? '#9caaae' : '#86c6ce',
        glass,
      )
      for (let k = 0.26; k < y - 0.08; k += 0.219)
        box(side * 0.138, k, side * 0.067, 0.304, 0.017, 0.475, '#c8cec8', solid, true)
      box(side * 0.138, y, side * 0.067, 0.32, 0.042, 0.49, chalk)
      box(side * 0.138, y + 0.042, side * 0.067, 0.275, 0.013, 0.43, '#6a8054')
      for (const j of [-1, 0, 1])
        b.tree(
          x + side * 0.14,
          y + 0.05,
          z + side * 0.067 + j * 0.128,
          0.085 + r(j + 21) * 0.045,
          0.22 + j * 0.08,
          true,
        )
    }
    box(-0.055, 0.19, -0.18, 0.175, roof - 0.075, 0.31, '#b6aa95')
    equipment(-0.058, roof + 0.12, -0.18, 0.129)
    return roof + 0.215
  }
  if (unit === 0) {
    ring(0.194, 0.681, h - 0.19, blue, glass)
    for (let y = 0.32; y < h; y += 0.36) ring(y, 0.696, 0.02, trim)
    ring(h, 0.712, 0.054, steel)
    ring(h + 0.054, 0.615, 0.18, blue, glass)
    ring(h + 0.234, 0.625, 0.03, chalk)
    ring(h + 0.264, 0.445, 0.04, '#64737b')
    equipment(0, h + 0.305, 0)
    return h + 0.375
  }
  if (unit === 1) {
    for (const k of [-1, 1]) {
      const top = k === 1 ? h : h * 0.84
      box(k * 0.188, 0.19, 0, 0.261, top - 0.19, 0.503, blue, glass)
      box(k * 0.188, top, 0, 0.276, 0.06, 0.516, trim)
      for (const v of [-0.244, 0.244]) box(k * 0.312, 0.19, v, 0.021, top - 0.08, 0.026, copper)
      equipment(k * 0.188, top + 0.06, 0, 0.129)
    }
    for (const y of [0.48, 0.735]) box(0, h * y, 0, 0.22, 0.104, 0.241, '#93bcc9', glass)
    return h + 0.14
  }
  if (unit === 4 || kind === 'office') {
    const top = h * (kind === 'office' ? 1.64 : 1.08)
    let y = 0.19
    for (let i = 0; i < 5; i++) {
      const w = 0.644 - 0.094 * i,
        dh = (top - 0.19) * [0.41, 0.238, 0.159, 0.117, 0.076][i]
      box(0, y, 0, w, dh, w, '#8faeb8', glass)
      for (const k of [-1, 1])
        for (const v of [-1, 1]) {
          box(k * w * 0.479, y, v * w * 0.48, 0.034, dh + 0.035, 0.037, '#d1bb96')
        }
      box(0, y + dh - 0.02, 0, w + 0.009, 0.028, w + 0.009, '#c0b6a3')
      y += dh
    }
    ring(top, 0.11, 0.203, steel)
    ring(top + 0.2, 0.019, 0.546, chalk)
    ring(top + 0.745, 0.029, 0.028, '#ff5533', b.m.glow)
    return top + 0.78
  }
  if (unit === 3 && r(19) > 0.42) {
    box(0, 0.19, 0, 0.571, h - 0.19, 0.58, blue, glass)
    for (const k of [-1, 1]) {
      for (let i = -2; i <= 2; i++) box(i * 0.116, 0.19, k * 0.295, 0.014, h - 0.12, 0.03, '#dbc6a0')
      for (let i = 0; i < 3; i++) {
        const a = h * (0.09 + i * 0.285),
          y = a + h * 0.285
        b.beam(
          new T.Vector3(x + k * 0.301, a, z - 0.28),
          new T.Vector3(x + k * 0.301, y, z + 0.28),
          0.032,
          chalk,
        )
        b.beam(
          new T.Vector3(x + k * 0.301, a, z + 0.28),
          new T.Vector3(x + k * 0.301, y, z - 0.28),
          0.032,
          chalk,
        )
      }
    }
    box(0, h, 0, 0.605, 0.051, 0.62, trim)
    equipment(0, h + 0.052, 0)
    return h + 0.13
  }
  const tiers = 4
  for (let i = 0; i < tiers; i++) {
    const a = i * 0.105,
      dh = (h - 0.19) / tiers
    b.add(x, 0.19 + i * dh, z, 0.554, dh, 0.613, blue, glass, 'box', a)
    b.add(x, 0.19 + (i + 1) * dh - 0.03, z, 0.572, 0.028, 0.633, trim, solid, 'box', a)
  }
  equipment(0.01, h, 0.043)
  return h + 0.076
}
