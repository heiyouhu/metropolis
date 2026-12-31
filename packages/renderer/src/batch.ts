import * as T from 'three'
import { crown } from './foliage'
import type { materials } from './materials'
export type Palette = ReturnType<typeof materials>
const drum = new T.CylinderGeometry(0.5, 0.5, 1, 32, 1, true)
const uv = drum.getAttribute('uv')
for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * Math.PI)
const geo = {
  drum,
  box: new T.BoxGeometry(),
  tree: crown,

  round: new T.CylinderGeometry(0.5, 0.5, 1, 16),
  plane: new T.PlaneGeometry().rotateX(-Math.PI / 2),
}
type Shape = keyof typeof geo
const up = new T.Vector3(0, 1, 0)
export class Batch {
  private bins = new Map<
    string,
    { mat: T.Material; shape: Shape; items: [T.Matrix4, T.Color][]; detail: boolean }
  >()
  constructor(public m: Palette) {}
  add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: string | number | T.Color,
    mat: T.Material = this.m.solid,
    shape: Shape = 'box',
    rotation = 0,
    detail = false,
  ) {
    const id = shape + mat.id + detail
    if (!this.bins.has(id)) this.bins.set(id, { shape, mat, items: [], detail })
    const q = new T.Quaternion().setFromAxisAngle(up, rotation)
    const matrix = new T.Matrix4().compose(new T.Vector3(x, y + h / 2, z), q, new T.Vector3(w, h, d))
    this.bins.get(id)!.items.push([matrix, new T.Color(tint)])
    return matrix
  }
  pavement(x: number, y: number, z: number, mask: number, tunnel = false) {
    return this.add(
      x,
      y,
      z,
      1,
      0.001,
      1,
      new T.Color(mask % 4, Math.floor(mask / 4), tunnel ? 0.36 : 1),
      this.m.road,
      'plane',
    )
  }
  beam(a: T.Vector3, b: T.Vector3, width: number, color: string) {
    const mid = a.clone().lerp(b, 0.5),
      dir = b.clone().sub(a)
    const m = this.add(0, 0, 0, 1, 1, 1, color)
    m.compose(
      mid,
      new T.Quaternion().setFromUnitVectors(up, dir.clone().normalize()),
      new T.Vector3(width, dir.length(), width),
    )
  }
  tree(x: number, y: number, z: number, size: number, r: number, urban = false) {
    const c = ['#3e752f', '#648b32', '#456e26', '#749637', '#305629', '#597a27', '#88a439'][
      Math.floor(r * 7) % 7
    ]
    const pine = !urban && r < 0.46
    const w = size * (pine ? 0.81 : 1.08)
    this.add(x, y, z, w, size * 1.32, w, c, pine ? this.m.pine : this.m.leaf, 'tree', r * 7)
    this.add(x, y + 0.009, z, size * 1.7, 0.001, size * 1.7, 'white', this.m.ao, 'plane', 0, true)
  }
  finish() {
    const root = new T.Group(),
      fine = new T.Group()
    for (const { shape, mat, items, detail } of this.bins.values()) {
      const mesh = new T.InstancedMesh(geo[shape], mat, items.length)
      items.forEach(([m, c], i) => {
        mesh.setMatrixAt(i, m)
        mesh.setColorAt(i, c)
      })
      mesh.castShadow = shape !== 'plane' && !detail
      mesh.receiveShadow = shape !== 'tree' && mat !== this.m.ao
      mesh.computeBoundingSphere()
      ;(detail ? fine : root).add(mesh)
    }
    if (fine.children.length) {
      const lod = new T.LOD()
      const center = new T.Box3().setFromObject(fine).getCenter(new T.Vector3())
      lod.position.copy(center)
      fine.position.copy(center).negate()
      lod.addLevel(fine, 0)
      lod.addLevel(new T.Group(), 34)
      root.add(lod)
    }
    return root
  }
}
export function disposeBatch(g: T.Object3D) {
  g.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
  })
  g.removeFromParent()
}
