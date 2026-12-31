import { lanePoint } from './signals'
import { type Layout, type PathPlan, rampLine } from '@metro/simulation'
import { drive, expressways, pavement } from './express'
import { layout, type Design } from '@metro/simulation'
import * as T from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import {
  height,
  LIMIT,
  SIDE,
  type Motion,
  district,
  hash,
  key,
  type Cell,
  type City,
  type Network,
} from '@metro/simulation'
import { landscape } from './land'
import { materials } from './materials'
import { Batch, disposeBatch } from './batch'
import { building, grove, street } from './blocks'
import { lineMap } from './lines'
import { traffic } from './traffic'

export type Layer =
  'transit' | 'normal' | 'value' | 'pollution' | 'noise' | 'traffic' | 'population' | 'income'
export type Lighting = 'day' | 'dusk' | 'night' | 'auto'
export type Weather = 'sun' | 'rain' | 'auto'
export type Input = {
  kind: 'down' | 'hover' | 'click' | 'end' | 'cancel'
  raw?: Cell
  cell: Cell | null
  drag: boolean
}
export function createRenderer(
  canvas: HTMLCanvasElement,
  onInput: (i: Input) => void,
  onStats: (n: Network) => void,
  onError: (s: string) => void,
) {
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  })
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(39, 1, 0.12, 320),
    controls = new OrbitControls(camera, canvas)
  const m = materials()
  const bg = new T.Color('#b5d9ec')
  scene.background = bg
  scene.fog = new T.FogExp2(bg, 0.016)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  const sky = new T.HemisphereLight('#fffcf9', '#bdcee1', 1.68)
  const sun = new T.DirectionalLight('#fff2d7', 2.18)
  sun.position.set(-21, 20, 11)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -21, right: 21, top: 21, bottom: -21, near: 1, far: 70 })
  sun.shadow.normalBias = 0.014
  sun.shadow.bias = -0.00016
  sun.shadow.camera.updateProjectionMatrix()
  scene.add(sun, sky, sun.target)
  controls.enableDamping = true
  controls.dampingFactor = 0.15
  controls.screenSpacePanning = false
  controls.maxPolarAngle = Math.PI * 0.431
  controls.minPolarAngle = 0.014
  controls.minDistance = 2.4
  controls.maxDistance = 108
  controls.mouseButtons = { LEFT: T.MOUSE.PAN, MIDDLE: T.MOUSE.ROTATE, RIGHT: T.MOUSE.ROTATE }
  controls.touches = { ONE: T.TOUCH.PAN, TWO: T.TOUCH.DOLLY_ROTATE }
  const resize = () => {
    renderer.setPixelRatio(
      Math.min(devicePixelRatio, 1.5, Math.sqrt(2500000 / (canvas.clientWidth * canvas.clientHeight))),
    )
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false)
    camera.aspect = canvas.clientWidth / canvas.clientHeight
    camera.updateProjectionMatrix()
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  let city: City, land: ReturnType<typeof landscape>, transit: ReturnType<typeof traffic>, net: Network
  let speed = 1,
    editing = false,
    layer: Layer = 'normal',
    light: Lighting = 'day',
    weather: Weather = 'sun',
    seed = -1,
    clock = 0
  let liveLoad: Record<string, number> = {}
  let lines: ReturnType<typeof lineMap>
  const tiles = new Map<string, { group: T.Group; signature: string }>(),
    boxes = new Map<string, T.Box3>()
  const home = () => {
    const demo = city && Object.keys(city.lots).length > 70
    const lots = city ? Object.values(city.lots) : []
    const focus =
      lots.length && !lots.some((l) => Math.abs(l.x) < 8 && Math.abs(l.z) < 8) ? lots[0] : null
    controls.target.set(focus?.x ?? (demo ? 1 : 0), 0, focus?.z ?? (demo ? -1 : 0))
    const hub = Object.values(city?.projects ?? {}).find((p) => p.design.type === 'clover')?.design.at
    const nodes = lots.filter((l) => l.deck)
    const stack = nodes.length >= 4 && nodes.some((n) => n.deck === 2)
    if (stack)
      controls.target.set(
        nodes.reduce((a, l) => a + l.x, 0) / nodes.length,
        0,
        nodes.reduce((a, l) => a + l.z, 0) / nodes.length,
      )
    if (hub) controls.target.set(hub.x, 0, hub.z)
    camera.position
      .copy(controls.target)
      .add(
        stack
          ? new T.Vector3(7, 14, 16)
          : hub
            ? new T.Vector3(6.5, 16, 15)
            : demo
              ? new T.Vector3(8.9, 10.9, 15.9)
              : new T.Vector3(5, 8, 10),
      )
    controls.update()
  }
  home()
  const grid = new T.GridHelper(SIDE, SIDE, 0xffffff, 0xffffff)
  grid.position.y = 0.038
  grid.material.transparent = true
  grid.material.opacity = 0.27
  grid.material.depthWrite = false
  grid.visible = false
  scene.add(grid)
  const quad = new T.PlaneGeometry(0.96, 0.96).rotateX(-Math.PI / 2)
  const preview = new T.InstancedMesh(
    quad,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.56, depthTest: false, depthWrite: false }),
    SIDE * 2,
  )
  preview.count = 0
  preview.frustumCulled = false
  preview.renderOrder = 7
  scene.add(preview)
  const ghost = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.77,
      depthTest: false,
      depthWrite: false,
    }),
  )
  ghost.renderOrder = 8
  ghost.visible = false
  scene.add(ghost)
  const routeOverlay = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      color: 0x53ffcd,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      depthTest: false,
      side: T.DoubleSide,
    }),
  )
  routeOverlay.visible = false
  routeOverlay.renderOrder = 10
  scene.add(routeOverlay)
  function highlight(points: Cell[], width: number, ok = true) {
    routeOverlay.visible = points.length > 1
    if (!routeOverlay.visible) return
    const v: number[] = [],
      idx: number[] = []
    points.forEach((p, i) => {
      const a = points[i - 1] ?? p,
        b = points[i + 1] ?? p
      const dx = b.x - a.x,
        dz = b.z - a.z
      const s = width / (Math.hypot(dx, dz) || 1)
      const y = 0.054 + ((p as { rise?: number }).rise ?? 0)
      v.push(p.x - dz * s, y, p.z + dx * s, p.x + dz * s, y, p.z - dx * s)
      const j = i * 2
      if (i) idx.push(j - 2, j - 1, j, j, j - 1, j + 1)
    })
    routeOverlay.geometry.dispose()
    routeOverlay.geometry = new T.BufferGeometry()
    routeOverlay.geometry.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    routeOverlay.geometry.setIndex(idx)
    routeOverlay.material.color.set(ok ? '#5affe0' : '#ff573b')
  }
  const handle = new T.Mesh(
    new T.RingGeometry(0.095, 0.16, 28).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ color: 0xffde97, depthTest: false, transparent: true }),
  )
  const guides = new T.Line(
    new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(), new T.Vector3()]),
    new T.LineDashedMaterial({
      color: 0xfff1d2,
      dashSize: 0.17,
      gapSize: 0.095,
      transparent: true,
      depthTest: false,
    }),
  )
  guides.renderOrder = handle.renderOrder = 9
  guides.frustumCulled = false
  guides.visible = handle.visible = false
  scene.add(handle, guides)
  const selectedRoad = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshBasicMaterial({
      color: 0x4ee6d6,
      opacity: 0.28,
      side: T.DoubleSide,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  selectedRoad.visible = false
  selectedRoad.renderOrder = 6
  scene.add(selectedRoad)
  let express: ReturnType<typeof expressways> | undefined
  const selection = new T.LineSegments(
    new T.EdgesGeometry(new T.BoxGeometry()),
    new T.LineBasicMaterial({ color: 0x59ffdf, depthTest: false, transparent: true }),
  )
  selection.visible = false
  selection.renderOrder = 8
  scene.add(selection)
  const heat = new T.InstancedMesh(
    quad,
    new T.MeshBasicMaterial({ transparent: true, opacity: 0.65, depthTest: false, depthWrite: false }),
    SIDE * SIDE,
  )
  heat.count = 0
  heat.frustumCulled = false
  heat.renderOrder = 4
  scene.add(heat)
  const rainGeo = new T.BufferGeometry(),
    drops = []
  for (let i = 0; i < 3200; i++) {
    const x = hash(i, 1) * 28 - 14,
      y = hash(i, 2) * 20,
      z = hash(i, 3) * 28 - 14
    drops.push(x, y, z, x + 0.018, y - 0.18, z)
  }
  rainGeo.setAttribute('position', new T.Float32BufferAttribute(drops, 3))
  const rain = new T.LineSegments(
    rainGeo,
    new T.LineBasicMaterial({ color: '#cfecff', transparent: true, opacity: 0.49 }),
  )
  scene.add(rain)
  function overlay(mode: Layer) {
    layer = mode
    heat.count = 0
    if (lines) lines.root.visible = mode === 'transit'
    if (mode === 'transit') return
    if (!city || mode === 'normal') return
    for (const l of Object.values(city.lots)) {
      if (mode === 'traffic' && l.kind !== 'road') continue
      if (mode === 'population' && l.kind !== 'home') continue
      if (mode === 'income' && !['shop', 'office', 'plant', 'home'].includes(l.kind)) continue
      const k = key(l)
      const value =
        mode === 'traffic'
          ? Math.min(1, (liveLoad[k] ?? 0) / 5)
          : mode === 'population'
            ? l.level / 3
            : mode === 'income'
              ? l.level * (l.kind === 'home' ? 0.14 : 0.31)
              : district(city, l)[mode] / 100
      const i = heat.count++
      heat.setMatrixAt(i, new T.Matrix4().makeTranslation(l.x, 0.07, l.z))
      heat.setColorAt(i, new T.Color().setHSL(0.36 - value * 0.36, 0.93, 0.5))
    }
    heat.instanceMatrix.needsUpdate = true
    if (heat.instanceColor) heat.instanceColor.needsUpdate = true
  }
  let previousGeometry = ''
  function rebuild(c: City, routing: Network, reset = false) {
    city = c
    if (seed !== c.seed) {
      if (land) {
        scene.remove(land.group)
        land.group.traverse((o) => {
          if (o instanceof T.Mesh) {
            o.geometry.dispose()
            o.material.map?.dispose()
            o.material.dispose()
          }
        })
      }
      for (const t of tiles.values()) disposeBatch(t.group)
      tiles.clear()
      emptyTiles.clear()
      boxes.clear()
      seed = c.seed
      night = -1
      land = landscape(seed)
      scene.add(land.group)
    }
    if (reset) home()
    syncTiles(c)
    const data = m.heights.image.data as Uint8Array
    data.fill(0)
    for (const [k, box] of boxes) {
      const lot = c.lots[k]
      if (lot) data[(lot.z + LIMIT) * SIDE + lot.x + LIMIT] = Math.min(255, Math.round(box.max.y * 32))
    }
    m.heights.needsUpdate = true
    const signature = JSON.stringify([c.seed, ...Object.values(c.projects ?? {}).map((p) => p.design)])
    if (signature !== previousGeometry) {
      previousGeometry = signature
      express?.dispose()
      express = expressways(c, m)
      scene.add(express.root)
    }
    refreshTraffic(c, routing)
  }
  let lastChunk = ''
  const emptyTiles = new Map<T.Group, T.Vector2>()
  function syncTiles(c: City) {
    const range = 10
    // Empty regions are populated with forest only when near the camera.
    const wanted = new Set<string>()
    for (const l of Object.values(c.lots))
      wanted.add(Math.floor(l.x / range) + ',' + Math.floor(l.z / range))
    for (const id of tiles.keys()) wanted.add(id)
    const ix = Math.floor(controls.target.x / range),
      iz = Math.floor(controls.target.z / range)
    lastChunk = ix + ',' + iz
    for (let x = ix - 3; x <= ix + 3; x++)
      for (let z = iz - 3; z <= iz + 3; z++) wanted.add(x + ',' + z)
    for (const part of wanted) {
      const [i, j] = part.split(',').map(Number)
      const id = i + ',' + j,
        old = tiles.get(id)
      let signature = ''
      for (let x = i * range - 1; x <= (i + 1) * range; x++)
        for (let z = j * range - 1; z <= (j + 1) * range; z++) {
          const l = c.lots[x + ',' + z]
          if (l)
            signature +=
              x + ',' + z + l.kind + l.level + l.mode + l.dir + l.part + l.ports + l.deck + ';'
        }
      if (!signature && (Math.abs(i - ix) > 3 || Math.abs(j - iz) > 3)) {
        if (old) {
          emptyTiles.delete(old.group)
          disposeBatch(old.group)
          tiles.delete(id)
        }
        continue
      }
      if (old?.signature === signature) continue
      if (old) {
        emptyTiles.delete(old.group)
        disposeBatch(old.group)
      }
      const batch = new Batch(m)
      for (let x = i * range; x < (i + 1) * range; x++)
        for (let z = j * range; z < (j + 1) * range; z++) {
          const k = x + ',' + z,
            l = c.lots[k]
          boxes.delete(k)
          if (!l) {
            grove(batch, c, x, z)
            continue
          }
          if (l.part) continue
          if (l.kind === 'road') {
            street(batch, l, c)
            if (l.deck)
              boxes.set(
                k,
                new T.Box3(
                  new T.Vector3(x - 0.42, l.deck * 0.44 - 0.08, z - 0.42),
                  new T.Vector3(x + 0.42, l.deck * 0.44 + 0.04, z + 0.42),
                ),
              )
          } else {
            const h = building(batch, l)
            boxes.set(
              k,
              new T.Box3(
                new T.Vector3(x - 0.405, 0.01, z - 0.405),
                new T.Vector3(x + 0.405, h, z + 0.405),
              ),
            )
          }
        }
      const group = batch.finish()
      tiles.set(id, { signature, group })
      if (!signature) emptyTiles.set(group, new T.Vector2((i + 0.5) * range, (j + 0.5) * range))
      scene.add(group)
    }
  }
  function refreshTraffic(c: City, routing: Network) {
    if (transit) {
      transit.discard()
      disposeBatch(transit.root)
    }
    net = routing
    transit = traffic(c, m, net)
    scene.add(transit.root)
    onStats(net)
    if (lines) {
      disposeBatch(lines.root)
      lines.material.dispose()
    }
    lines = lineMap(c, net, m)
    scene.add(lines.root)
    renderer.shadowMap.needsUpdate = true
    overlay(layer)
  }
  const ray = new T.Raycaster(),
    plane = new T.Plane(new T.Vector3(0, 1, 0), -0.02)
  let raw: Cell | undefined
  function hit(ev: PointerEvent) {
    const rect = canvas.getBoundingClientRect()
    ray.setFromCamera(
      new T.Vector2(
        ((ev.clientX - rect.left) / rect.width) * 2 - 1,
        1 - ((ev.clientY - rect.top) / rect.height) * 2,
      ),
      camera,
    )
    const pos = ray.ray.intersectPlane(plane, new T.Vector3())
    if (!pos) return null
    raw = { x: pos.x, z: pos.z }
    let nearest = ray.ray.origin.distanceToSquared(pos),
      p = { x: Math.round(pos.x), z: Math.round(pos.z) }
    if (!editing && city)
      for (const [k, box] of boxes) {
        const v = ray.ray.intersectBox(box, new T.Vector3())
        if (v && v.distanceToSquared(ray.ray.origin) < nearest) {
          nearest = v.distanceToSquared(ray.ray.origin)
          const { x, z } = city.lots[k]
          p = { x, z }
        }
      }
    return p
  }
  const abort = new AbortController(),
    opts = { signal: abort.signal }
  let start: { x: number; y: number; id: number } | undefined
  canvas.addEventListener(
    'pointerdown',
    (ev) => {
      if (ev.button !== 0) return
      if (!ev.isPrimary) {
        start = undefined
        return
      }
      start = { x: ev.clientX, y: ev.clientY, id: ev.pointerId }
      canvas.setPointerCapture(ev.pointerId)
      onInput({ kind: 'down', cell: hit(ev), drag: false })
    },
    opts,
  )
  const moved = (e: PointerEvent) => !!start && Math.hypot(e.clientX - start.x, e.clientY - start.y) > 5
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (editing && e.isPrimary && (e.buttons === 0 || e.buttons === 1))
        onInput({ kind: 'hover', cell: hit(e), raw, drag: moved(e) })
    },
    opts,
  )
  canvas.addEventListener(
    'pointerup',
    (e) => {
      if (e.pointerId !== start?.id) return
      const drag = moved(e)
      start = undefined
      onInput({ kind: drag ? 'end' : 'click', cell: hit(e), raw, drag })
    },
    opts,
  )
  canvas.addEventListener(
    'pointercancel',
    () => {
      start = undefined
      onInput({ kind: 'cancel', cell: null, drag: false })
    },
    opts,
  )
  canvas.addEventListener(
    'pointerleave',
    () => {
      preview.count = 0
      ghost.visible = guides.visible = handle.visible = false
    },
    opts,
  )
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault()
      onError('显卡上下文中断，请刷新恢复最近存档')
    },
    opts,
  )
  const keys = new Set<string>()
  window.addEventListener(
    'keydown',
    (e) => {
      if (!(e.target instanceof HTMLInputElement)) keys.add(e.code)
    },
    opts,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), opts)
  window.addEventListener('blur', () => keys.clear(), opts)
  let last = performance.now(),
    startTime = last,
    frames = 0,
    fps = 0,
    raf = 0,
    total = 0,
    night = -1,
    wet = false
  const axis = (a: string, b: string) => Number(keys.has(a)) - Number(keys.has(b))
  const rotate = (a: number) =>
    camera.position
      .sub(controls.target)
      .applyAxisAngle(new T.Vector3(0, 1, 0), a)
      .add(controls.target)
  const pan = (x: number, z: number) => {
    const rel = camera.position.clone().sub(controls.target)
    rel.y = 0
    rel.normalize()
    const delta = rel
      .clone()
      .multiplyScalar(z)
      .add(new T.Vector3(rel.z, 0, -rel.x).multiplyScalar(x))
    controls.target.add(delta)
    camera.position.add(delta)
  }
  let compass: HTMLElement | null = null
  const frame = (now: number) => {
    const dt = Math.max(0, Math.min(0.1, (now - last) / 1000))
    last = now
    const k = dt * controls.getDistance() * 0.56
    if (keys.size) {
      pan(k * axis('KeyD', 'KeyA'), k * axis('KeyS', 'KeyW'))
      rotate(dt * axis('KeyE', 'KeyQ'))
    }
    const prev = controls.target.clone()
    controls.target.clamp(new T.Vector3(-LIMIT, 0, -LIMIT), new T.Vector3(LIMIT, 0, LIMIT))
    camera.position.add(controls.target).sub(prev)
    controls.update()
    if (city) {
      // Check the full sightline, not just the position of the camera.
      const { x, z } = controls.target,
        dx = camera.position.x - x,
        dz = camera.position.z - z
      let need = camera.position.y
      const targetY = Math.max(0, height(x, z, city.seed))
      for (let i = 1; i <= 16; i++) {
        const t = i / 16
        const floor = height(x + dx * t, z + dz * t, city.seed)
        if (floor > 0.08) need = Math.max(need, Math.min(27, (floor - targetY * (1 - t)) / t + 0.64))
      }
      if (camera.position.y < need || targetY > 0.08) {
        camera.position.y = need
        camera.lookAt(x, targetY, z)
        camera.updateMatrixWorld()
      }
    }
    compass ??= document.getElementById('compass')
    if (compass) compass.style.transform = 'rotate(' + controls.getAzimuthalAngle() + 'rad)'
    if (land) {
      const tile = Math.floor(controls.target.x / 10) + ',' + Math.floor(controls.target.z / 10)
      if (tile !== lastChunk) syncTiles(city)
      const elapsed = dt * speed
      total += elapsed
      clock += elapsed
      land.time.value = total
      const distance = controls.getDistance()
      transit.update(elapsed, distance, camera)
      if (
        Math.hypot(
          sun.target.position.x - controls.target.x,
          sun.target.position.z - controls.target.z,
        ) > 9
      ) {
        sun.target.position.copy(controls.target)
        sun.position.set(-21, light === 'dusk' ? 9 : 20, 11).add(controls.target)
        renderer.shadowMap.needsUpdate = true
      }
      const n =
        light === 'auto'
          ? Math.min(1, Math.max(0, 0.5 - 1.35 * Math.sin((clock / 240 - 0.25) * Math.PI * 2)))
          : light === 'dusk'
            ? 0.36
            : Number(light === 'night')
      const rainy = weather === 'rain' || (weather === 'auto' && Math.floor(clock / 72) % 4 === 2)
      land.update(controls.target.x, controls.target.z, distance)
      m.focus.value.set(controls.target.x, controls.target.z)
      for (const [group, at] of emptyTiles)
        group.visible = at.distanceToSquared(m.focus.value) < 38.1 ** 2
      land.haze.value = Math.min(1, 35 / distance)
      ;(scene.fog as T.FogExp2).density = (rainy ? 0.035 : 0.014) * Math.min(1, 25 / distance)
      const golden =
        light === 'dusk' ? 1 : light === 'auto' ? Math.max(0, 1 - Math.abs(n - 0.38) * 2.5) : 0
      if (night !== n || wet !== rainy || m.dusk.value !== golden) {
        if ((m.dusk.value === 1) !== (light === 'dusk')) {
          sun.position.set(-21, light === 'dusk' ? 9 : 20, 11).add(sun.target.position)
          renderer.shadowMap.needsUpdate = true
        }
        m.dusk.value = land.dusk.value = golden
        sun.color.set('#fff2d7').lerp(new T.Color('#ffb371'), golden)
        night = n
        wet = rainy
        m.wetness.value = wet ? 1 : 0
        rain.visible = wet
        m.pool.opacity = night * 0.36
        m.night.value = night
        land.light.value = (1 - night * 0.88) * (wet ? 0.65 : 1)
        sky.intensity = (1.41 - night * 1.08) * (wet ? 0.8 : 1)
        sun.intensity = (2.54 - night * 2.39) * (wet ? 0.35 : 1)
        sky.color
          .set('#e8f3ff')
          .lerp(new T.Color('#6090dd'), night)
          .lerp(new T.Color('#b8bded'), golden * 0.65)
        bg.set(wet ? '#92a6ad' : '#c6e0ed').lerp(new T.Color('#142544'), night)
        bg.lerp(new T.Color('#edb896'), golden * 0.88)
        scene.fog!.color.copy(bg)
      }
      if (wet) rain.position.set(controls.target.x, -((total * 8) % 8), controls.target.z)
    }
    renderer.render(scene, camera)
    frames++
    if (now - startTime > 1000) {
      fps = (frames * 1000) / (now - startTime)
      frames = 0
      startTime = now
    }
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)
  return {
    rebuild,
    motion: (m: Motion) => {
      transit?.motion(m)
      if (m.report) {
        liveLoad = m.report.load
        if (layer === 'traffic') overlay(layer)
      }
    },
    center: () => ({ x: controls.target.x, z: controls.target.z }),
    travel: (p: Cell) => {
      const diff = new T.Vector3(p.x, 0, p.z).sub(controls.target)
      camera.position.add(diff)
      controls.target.add(diff)
      controls.update()
    },
    overlay,
    home,
    north: () => rotate(-controls.getAzimuthalAngle()),
    zoom: (factor: number) =>
      camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target),
    setMode: (edit: boolean) => {
      routeOverlay.visible = false
      editing = edit
      grid.visible = edit
      controls.mouseButtons.LEFT = edit ? null : T.MOUSE.PAN
      controls.touches.ONE = edit ? null : T.TOUCH.PAN
      preview.count = 0
      ghost.visible = guides.visible = handle.visible = false
    },
    setTime: (s: number, l: Lighting, w: Weather, t: number) => {
      speed = s
      light = l
      weather = w
      clock = t + 104
    },
    ramp: (plan?: Layout, index = 0, ok = true) =>
      highlight(plan ? rampLine(plan, index) : [], 0.16, ok),
    journey: (points: Cell[]) => highlight(points, 0.082),
    trace: ({ points, lanes }: PathPlan) => {
      const line: Cell[] = []
      for (let i = 0; i < lanes.length; i++)
        for (let j = 0; j < 10; j++) {
          const t = j / 10,
            u = t * t * (3 - 2 * t),
            lane = (lanes[i - 1] ?? lanes[i]) * (1 - u) + lanes[i] * u
          const offset = 0.239 - 0.131 * lane
          line.push(
            (points[i].project || points[i + 1].project ? drive : lanePoint)(points, i + t, offset),
          )
        }
      highlight(line, 0.067)
    },
    select: (p: Cell | null) => {
      const id = p && city?.lots[key(p)]?.part
      selectedRoad.visible = !!id
      if (id) {
        selectedRoad.geometry.dispose()
        selectedRoad.geometry = pavement([layout(city.projects![id].design)])
      }
      selection.visible = !!p && !id
      if (p) {
        const h = boxes.get(key(p))?.max.y ?? 0.05
        const floor = (city?.lots[key(p)]?.deck ?? 0) * 0.44
        selection.position.set(p.x, (h + floor) / 2, p.z)
        selection.scale.set(1, h - floor + 0.12, 1)
      }
    },
    preview: (cells: Cell[], ok: boolean, design?: Design) => {
      ghost.visible = !!design
      handle.visible = guides.visible = design?.type === 'curve'
      if (design?.type === 'curve') {
        const attr = guides.geometry.getAttribute('position')
        const start = (design.span?.from ?? 0) * 0.44,
          end = (design.span?.to ?? 0) * 0.44
        ;[design.at, design.bend, design.end].forEach((v, i) =>
          attr.setXYZ(i, v.x, 0.08 + start + ((end - start) * i) / 2, v.z),
        )
        attr.needsUpdate = true
        guides.computeLineDistances()
        handle.position.set(design.bend.x, 0.08 + (start + end) / 2, design.bend.z)
      }
      if (design) {
        ghost.geometry.dispose()
        ghost.geometry = pavement([layout(design)])
        ghost.material.color.set(ok ? '#12edb3' : '#ff553f')
      }
      preview.count = Math.min(SIDE * 2, cells.length)
      preview.material.color.set(ok ? '#12edb3' : '#ff553f')
      cells
        .slice(0, SIDE * 2)
        .forEach((p, i) => preview.setMatrixAt(i, new T.Matrix4().makeTranslation(p.x, 0.056, p.z)))
      preview.instanceMatrix.needsUpdate = true
    },
    metrics: () => ({
      fps: Math.round(fps),
      centerX: controls.target.x,
      centerZ: controls.target.z,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      firstVehicle: transit?.sample(),
      vehicles: net?.routes.length ?? 0,
      distance: controls.getDistance(),
      total,
    }),
    dispose: () => {
      cancelAnimationFrame(raf)
      abort.abort()
      observer.disconnect()
      controls.dispose()
      renderer.dispose()
    },
  }
}
export type View = ReturnType<typeof createRenderer>