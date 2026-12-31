import * as T from 'three'
import { height, noise, hash, shore } from '@metro/simulation'

// Every patch includes a short skirt to cover height differences at LOD joins.
// Skirt vertices are flagged (aGround.y) and shaded as extensions of the surface
// so MSAA samples landing on a shared patch edge never show a dark cliff.
const SKIRT = 2.7
export function regions(seed: number, ground: T.Material, water: T.Material) {
  const group = new T.Group()
  function distinctForest(x: number, z: number, y: number, d: number) {
    return d > 1.2 && y < 5.2 && noise(x / 3, z / 3, seed + 55) > 0.26
  }
  const patches = new Map<string, { tile: T.Group; level: number }>()
  const span = 24
  const evergreen = new T.Color('#29533d'),
    sand = new T.Color('#d4c298'),
    stone = new T.Color('#85877c')
  function patch(i: number, j: number, level: number) {
    const g = new T.Group(),
      n = [8, 20, 48][level],
      side = n + 1,
      // Surface grid followed by four skirt strips (boundary row + dropped row).
      base = side * side,
      count = base + 4 * side * 2
    const positions = new Float32Array(count * 3),
      colors = new Float32Array(count * 3),
      uvs = new Float32Array(count * 2),
      // x: un-displaced surface height, y: 1 on skirt vertices (0 on the surface).
      aux = new Float32Array(count * 2)
    let minDepth = Infinity
    const shade = new T.Color(),
      normal = new T.Vector3()
    const paint = (k: number, x: number, z: number, y: number, d: number, skirt: number) => {
      positions[k * 3] = x
      positions[k * 3 + 1] = y - (skirt ? SKIRT : 0)
      positions[k * 3 + 2] = z
      uvs[k * 2] = x / 5
      uvs[k * 2 + 1] = z / 5
      aux[k * 2] = y
      aux[k * 2 + 1] = skirt
      const broad = noise(x * 0.095, z * 0.095, seed),
        fine = noise(x * 0.63, z * 0.63, seed + 9)
      shade
        .set('#99a967')
        .lerp(evergreen, Math.min(0.96, 0.13 + broad * 0.59 + fine * 0.19 + Math.min(0.42, y * 0.16)))
      if (y > 3.2) shade.lerp(stone, Math.min(1, (y - 3.2) * 0.34 + fine * 0.22))
      if (d < 1.3) shade.lerp(sand, Math.min(1, (1.3 - d) * 1.75))
      if (distinctForest(x, z, y, d)) {
        const treeLine = Math.min(0.38, Math.max(0, (Math.max(Math.abs(x), Math.abs(z)) - 16) / 32))
        shade.lerp(evergreen, treeLine)
      }
      shade.multiplyScalar(0.9 + 0.18 * hash(Math.round(x * 8), Math.round(z * 8)))
      shade.toArray(colors, k * 3)
    }
    const sample = (x: number, z: number) => {
      const d = shore(x, z, seed),
        y = height(x, z, seed)
      minDepth = Math.min(d, minDepth)
      return { x, z, y, d }
    }
    // Stitched boundary normals from world-space samples rather than the
    // vertical skirt faces, so adjacent LOD levels agree on the lighting.
    const stitch = (x: number, z: number) =>
      normal
        .set(
          height(x - 0.5, z, seed) - height(x + 0.5, z, seed),
          1,
          height(x, z - 0.5, seed) - height(x, z + 0.5, seed),
        )
        .normalize()
    for (let v = 0; v <= n; v++)
      for (let u = 0; u <= n; u++) {
        const x = (i + u / n) * span, z = (j + v / n) * span, s = sample(x, z)
        paint(u + side * v, x, z, s.y, s.d, 0)
      }
    const index: number[] = []
    for (let v = 0; v < n; v++)
      for (let u = 0; u < n; u++) {
        const a = u + side * v, b = a + side, c = b + 1, d = a + 1
        index.push(a, b, d, b, c, d)
      }
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.BufferAttribute(positions, 3))
    geom.setAttribute('color', new T.BufferAttribute(colors, 3))
    geom.setAttribute('uv', new T.BufferAttribute(uvs, 2))
    geom.setAttribute('aGround', new T.BufferAttribute(aux, 2))
    geom.setIndex(index)
    geom.computeVertexNormals()
    const normals = geom.getAttribute('normal')
    for (let v = 0; v <= n; v++)
      for (let u = 0; u <= n; u++)
        if (u === 0 || u === n || v === 0 || v === n) {
          const k = u + side * v
          const a = stitch(positions[k * 3], positions[k * 3 + 2])
          normals.setXYZ(k, a.x, a.y, a.z)
        }
    // Skirts follow each boundary clockwise (seen from above, +z downward) so
    // their outward faces are front-facing from the side they protect.
    const edges = [
      [i * span, j * span, (i + 1) * span, j * span],
      [(i + 1) * span, j * span, (i + 1) * span, (j + 1) * span],
      [(i + 1) * span, (j + 1) * span, i * span, (j + 1) * span],
      [i * span, (j + 1) * span, i * span, j * span],
    ]
    for (const [e, [ax, az, bx, bz]] of edges.entries()) {
      const top = base + e * side * 2, bottom = top + side
      for (let s = 0; s <= n; s++) {
        const x = ax + ((bx - ax) * s) / n, z = az + ((bz - az) * s) / n, p = sample(x, z)
        paint(top + s, x, z, p.y, p.d, 1)
        paint(bottom + s, x, z, p.y, p.d, 1)
        const q = stitch(x, z)
        normals.setXYZ(top + s, q.x, q.y, q.z)
        normals.setXYZ(bottom + s, q.x, q.y, q.z)
        if (s < n) index.push(top + s, top + s + 1, bottom + s + 1, top + s, bottom + s + 1, bottom + s)
      }
    }
    geom.setIndex(index)
    geom.computeBoundingSphere()
    const land = new T.Mesh(geom, ground)
    land.receiveShadow = true
    g.add(land)
    if (minDepth < 3) {
      const m = level === 2 ? 32 : 16
      const sea = new T.PlaneGeometry(span, span, m, m)
        .rotateX(-Math.PI / 2)
        .translate((i + 0.5) * span, -0.175, (j + 0.5) * span)
      const a = sea.getAttribute('position'),
        d = new Float32Array(a.count)
      for (let k = 0; k < a.count; k++) d[k] = -shore(a.getX(k), a.getZ(k), seed)
      sea.setAttribute('depth', new T.BufferAttribute(d, 1))
      g.add(new T.Mesh(sea, water))
    }
    group.add(g)
    return { tile: g, level }
  }
  function remove(tile: T.Group) {
    for (const a of tile.children) if (a instanceof T.Mesh) a.geometry.dispose()
    tile.removeFromParent()
  }
  let last = ''
  function update(x: number, z: number, distance: number) {
    const detail = distance < 35 ? 2 : distance < 70 ? 1 : 0
    const token = Math.round(x / 9) + ',' + Math.round(z / 9) + ',' + detail
    if (last === token) return
    last = token
    for (let i = -9; i < 9; i++)
      for (let j = -9; j < 9; j++) {
        const dist = Math.hypot(x - (i + 0.5) * span, z - (j + 0.5) * span)
        const k = i + ',' + j,
          old = patches.get(k)
        const level =
          dist > Math.max(103, distance * 1.76) ? -1 : dist < 38 && detail === 2 ? 2 : dist < 64 ? 1 : 0
        if (level === (old?.level ?? -1)) continue
        if (old) {
          remove(old.tile)
          patches.delete(k)
        }
        if (level >= 0) patches.set(k, patch(i, j, level))
      }
  }
  return { group, update }
}