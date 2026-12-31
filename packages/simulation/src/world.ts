export type Cell = { x: number; z: number }
export const key = ({ x, z }: Cell) => x + ',' + z
export const neighbors = ({ x, z }: Cell) => [
  { x: x + 1, z },
  { x, z: z + 1 },
  { x: x - 1, z },
  { x, z: z - 1 },
]
export function hash(x: number, z: number, s = 0) {
  let n = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 144269)
  n = Math.imul(n ^ (n >>> 13), 1274126177)
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}
export function noise(x: number, z: number, s = 0) {
  const a = Math.floor(x),
    b = Math.floor(z)
  const f = (t: number) => t * t * (3 - 2 * t),
    u = f(x - a),
    v = f(z - b)
  return (
    (hash(a, b, s) * (1 - u) + hash(a + 1, b, s) * u) * (1 - v) +
    (hash(a, b + 1, s) * (1 - u) + hash(a + 1, b + 1, s) * u) * v
  )
}
// Positive land distance, in lots. The first seed keeps a broad central plain.
export function shore(x: number, z: number, seed: number) {
  const p = seed % 19
  const bank = 9 + Math.sin(z * 0.31 + p) * 1.6 + Math.sin(z * 0.12 + p) * 2.5
  const far = 24 + Math.sin(0.18 * z + p) * 4 + Math.max(0, z * 0.68)
  const estuary = Math.max(1, Math.abs(z) - 40)
  const channel = Math.abs(z - 66 - 6 * Math.sin(x * 0.09 + p)) - 2.6
  const outer = Math.min(Math.hypot(x + 68, z + 57) - 7, Math.hypot(x - 53, z + 49) - 6.5, channel)
  const lake = Math.hypot(x + 23, (z - 14) * 1.25) - 4.2
  return (
    Math.min(Math.max(bank - x, x - far), lake, Math.max(outer, 2 - estuary)) +
    0.52 * (noise(x * 0.57, z * 0.57, seed) - 0.5)
  )
}
export function height(x: number, z: number, seed: number) {
  const d = shore(x, z, seed)
  if (d < 0.8) return Math.max(-1, (d - 0.8) * 0.36)
  const edge = Math.max(-x - 19, -z - 16, z - 20, x - 27, 0)
  const radius = Math.max(Math.abs(x), Math.abs(z))
  // Preserve first-generation elevations inside the old boundary.
  const warp = (noise(x / 14, z / 14, seed + 35) - 0.5) * 18
  const ridge = Math.max(0, 1 - Math.max(0, radius - 40) / (11 + warp))
  const plains = Math.min(
    1,
    Math.max(0, (radius - 86) / 15, (noise(x / 25, z / 24, seed + 41) - 0.63) * 3.4),
  )
  const pass = Math.min(1, Math.max(0, (Math.abs(z + 6) - 3) / 6))
  const basin = Math.min(1, Math.max(0, (Math.hypot(Math.abs(x) - 65, z + 6) - 16 + warp * 0.32) / 10))
  const scale = radius <= 40 ? 1 : Math.min(1, Math.max(ridge, plains * basin), pass + ridge)
  const t = Math.min(1, edge / 22, (d - 0.8) / 6) * scale
  return (
    t *
    t *
    (3 - 2 * t) *
    (noise(x / 12, z / 12, seed) * 10 + noise(x / 4, z / 4, seed) * 2.4 + noise(x, z, seed) * 0.65)
  )
}
export function terrain(c: Cell, seed: number) {
  if (
    !Number.isInteger(c.x) ||
    !Number.isInteger(c.z) ||
    Math.abs(c.x) > LIMIT ||
    Math.abs(c.z) > LIMIT
  )
    return '界外'
  if (shore(c.x, c.z, seed) < 1.15) return '水域'
  return height(c.x, c.z, seed) > 0.08 ? '山地' : '陆地'
}
export function path(a: Cell, b: Cell): Cell[] {
  const out: Cell[] = []
  if ([a.x, a.z, b.x, b.z].some((n) => !Number.isInteger(n) || Math.abs(n) > LIMIT)) return out
  const c = { x: a.x, z: a.z }
  out.push({ ...c })
  const first = Math.abs(a.x - b.x) >= Math.abs(a.z - b.z) ? 'x' : 'z'
  for (const k of [first, first === 'x' ? 'z' : 'x'] as const)
    while (c[k] !== b[k]) {
      c[k] += Math.sign(b[k] - c[k])
      out.push({ ...c })
    }
  return out
}

export const LIMIT = 96
export const SIDE = LIMIT * 2 + 1
