import { create } from 'zustand'
import {
  createCity,
  acceptable,
  navigate,
  dist,
  type Layout,
  key,
  path,
  quote,
  LIMIT,
  type TrafficReport,
  type City,
  type Response,
  type Command,
  type Cell,
  type Edit,
  type Kind,
  type Mode,
  type Stats,
} from '@metro/simulation'
import {
  createRenderer,
  type Input,
  type Layer,
  type Lighting,
  type Weather,
  type View,
} from '@metro/renderer'
import * as db from './db'
export type Tool = Kind | 'inspect' | 'remove' | 'move'
export type Panel =
  | 'residents'
  | 'atlas'
  | 'city'
  | 'new'
  | 'files'
  | 'charts'
  | 'layers'
  | 'help'
  | 'services'
  | 'streets'
  | 'transit'
  | null
export const designs = {
  span: '自由立交',
  curve: '自由曲线',
  viaduct: '曲线高架',
  clover: '苜蓿叶立交',
}
type Shape = keyof typeof designs
type State = {
  span: import('@metro/simulation').Span
  navigation?: Cell
  shape?: Shape
  endpoint?: Cell
  avoid: boolean
  upgrade: boolean
  traffic?: TrafficReport
  city?: City
  stats?: Stats
  tool: Tool
  mode: Mode
  selected: Cell | null
  anchor: Cell | null
  speed: number
  panel: Panel
  layer: Layer
  lighting: Lighting
  weather: Weather
  advisor: boolean
  message: string
  hint: string
  failure: string
  storage: string
  jam: number
  lines: number
  cars: number
}
export const useGame = create<State>(() => ({
  span: { from: 0, to: 1, single: false },
  tool: 'inspect',
  upgrade: false,
  avoid: false,
  mode: 'normal',
  selected: null,
  anchor: null,
  speed: 1,
  panel: null,
  layer: 'normal',
  lighting: 'day',
  weather: 'sun',
  advisor: true,
  message: '',
  hint: '',
  failure: '',
  storage: '',
  jam: 0,
  lines: 0,
  cars: 0,
}))
const get = useGame.getState,
  set = useGame.setState
let worker: Worker,
  view: View,
  timer: number,
  down: Cell | null = null,
  canSave = true
const dispatch = (command: Command) => worker.postMessage(command)
const problem = (e: unknown) => set({ storage: '存档异常 · ' + String(e) })
export function toast(message: string) {
  clearTimeout(timer)
  set({ message })
  timer = window.setTimeout(() => set({ message: '' }), 2100)
}
export function panel(value: Panel) {
  set({ panel: get().panel === value ? null : value })
}
export function showAdvisor() {
  if (get().tool !== 'inspect') tool('inspect')
  set({ advisor: true, panel: null })
}
export function hideAdvisor() {
  set({ advisor: false })
}
export function toggleAdvisor() {
  const s = get()
  if (s.advisor && !s.panel && !s.selected) hideAdvisor()
  else showAdvisor()
}
export function tool(value: Tool, mode: Mode = 'normal', upgrade = false, avoid = false) {
  down = null
  const selected = value === 'move' ? get().selected : null
  set({
    navigation: undefined,
    shape: undefined,
    endpoint: undefined,
    upgrade,
    avoid,
    tool: value,
    selected,
    panel: null,
    anchor: null,
    hint: '',
    mode,
  })
  view.select(selected)
  view.setMode(value !== 'inspect')
}
export function beginNavigation(p: Cell) {
  tool('road')
  set({ navigation: p })
  view.select(p)
}
export function watchResident(id: number) {
  view.journey([])
  dispatch({ type: 'watch', index: id - 1 })
}
export function locateResident() {
  const w = get().traffic?.watched
  if (!w) return
  view.travel(w.at)
  view.journey(w.path)
}
export function showRamp(plan?: Layout, i = 0, ok = true) {
  view.ramp(plan, i, ok)
}
export function engineer(shape: Shape) {
  tool('road', 'highway')
  set({ shape })
}
export function configure(update: Partial<Pick<State, 'speed' | 'lighting' | 'weather' | 'layer'>>) {
  set(update)
  const { speed, lighting, weather, city, layer } = get()
  if (update.layer) view.overlay(layer)
  if (update.speed !== undefined) {
    dispatch({ type: 'speed', speed })
    if (speed === 0 && city) void persist(city)
  }
  view.setTime(speed, lighting, weather, city?.tick ?? 0)
}
export const camera = (action: 'in' | 'out' | 'reset' | 'north') =>
  action === 'reset'
    ? view.home()
    : action === 'north'
      ? view.north()
      : view.zoom(action === 'in' ? 0.76 : 1.32)
export function edit(edit: Edit) {
  dispatch({ type: 'edit', edit })
}
function action(p: Cell, drag: boolean, raw?: Cell): Edit | undefined {
  const { tool: t, selected, anchor, mode, shape, endpoint } = get()
  if (shape === 'clover') return { type: 'clover', at: p }
  if (shape && anchor) {
    const end = endpoint ?? p
    return {
      type: 'curve',
      at: anchor,
      end,
      bend: endpoint ? (raw ?? p) : { x: (anchor.x + end.x) / 2, z: (anchor.z + end.z) / 2 },
      elevated: shape === 'viaduct' || shape === 'span',
      span: shape === 'span' ? get().span : undefined,
    }
  }
  switch (t) {
    case 'inspect':
      return
    case 'move':
      return selected ? { type: 'move', from: selected, at: p } : undefined
    case 'remove':
      return { type: 'remove', at: p }
    case 'road':
      return {
        type: 'build',
        kind: t,
        at: anchor ?? (drag ? down : null) ?? p,
        end: p,
        mode,
        upgrade: get().upgrade,
        avoid: get().avoid,
      }
    default:
      return { type: 'build', kind: t, at: p }
  }
}
function input({ cell: p, kind, drag, raw }: Input) {
  const { city, tool: t, anchor, panel: open, shape, endpoint } = get()
  if (!city || open === 'new' || open === 'files' || open === 'help') return
  if (kind === 'cancel') {
    down = null
    return
  }
  if (!p) return
  if (kind === 'down') {
    down = p
    return
  }
  const from = get().navigation
  if (from) {
    if (kind === 'hover' || drag) return
    if (!city.lots[key(p)] || city.lots[key(p)].kind !== 'road' || city.lots[key(p)].part) {
      toast('请选择普通道路或专用路段接口')
      return
    }
    const result = navigate(city, from, p, undefined, get().traffic?.load)
    view.trace(result)
    const length = result.points.slice(1).reduce((s, v, i) => s + dist(v, result.points[i]), 0)
    const shifts = result.lanes.filter((v, i, a) => i && v !== a[i - 1]).length
    set({
      hint: !length
        ? '未找到通行路径'
        : Math.round(32 * length) +
          ' m · ' +
          (result.lanes[0] ? '内' : '外') +
          '侧出发 · 换道 ' +
          shifts +
          ' 次',
    })
    return
  }
  if (kind === 'hover') {
    if (t === 'inspect') return
    const e = action(p, drag, raw)
    if (e) {
      const { error, cost, cells } = quote(city, e)
      const design = e.type === 'clover' || e.type === 'curve' ? e : undefined
      if (design && acceptable(design))
        view.preview(design.type === 'curve' ? [design.at, design.end] : [p], !error, design)
      else
        view.preview(
          error ? (e.type === 'build' && e.end ? path(e.at, e.end) : [p]) : cells,
          !error && t !== 'remove',
        )
      const hint =
        error ||
        (cells.length > 1 ? cells.length + ' 格 · ' : '') +
          (cost < 0 ? '+' : '') +
          '¥' +
          Math.abs(cost).toLocaleString()
      if (get().hint !== hint) set({ hint })
    }
    return
  }
  if (drag && t !== 'road') return
  if (open) set({ panel: null })
  if (t === 'inspect') {
    const selected = city.lots[key(p)] ? p : null
    set({ selected })
    view.select(selected)
    return
  }
  if (shape && shape !== 'clover' && !endpoint && (anchor || (drag && down))) {
    const start = anchor ?? down!
    if (Math.hypot(start.x - p.x, start.z - p.z) < (shape === 'viaduct' ? 7 : 2)) {
      toast(shape === 'viaduct' ? '高架两端至少相距 7 格' : '两端至少相距 2 格')
      return
    }
    set({ anchor: start, endpoint: p, hint: '' })
    return
  }
  if (t === 'road' && !anchor && !drag && shape !== 'clover') {
    if (Math.abs(p.x) > LIMIT || Math.abs(p.z) > LIMIT) {
      toast('超出可建设边界')
      return
    }
    set({ anchor: p })
    view.preview([p], true)
    return
  }
  const e = action(p, drag, raw)
  if (!e) return
  const q = quote(city, e)
  if (q.error) {
    toast(q.error)
    return
  }
  edit(e)
  view.preview([], true)
  set({ anchor: null, endpoint: undefined, hint: '' })
  if (t === 'move') tool('inspect')
}
async function persist(c: City) {
  if (!canSave) return
  try {
    await db.save(c)
    set({ storage: '' })
  } catch (e) {
    problem(e)
  }
}
export async function manual() {
  const c = get().city
  if (!c) return
  try {
    await db.save(c, crypto.randomUUID())
    toast('已保存 · ' + c.name)
    set({ panel: null })
  } catch (e) {
    problem(e)
  }
}
export async function openCity(source: City | string) {
  try {
    const c = typeof source === 'string' ? await db.load(source) : source
    if (!c) throw Error('找不到城市')
    const previous = get().city
    if (previous && canSave) await db.save(previous, 'backup')
    canSave = true
    tool('inspect')
    configure({ layer: 'normal' })
    set({ advisor: c.pop < 100 })
    dispatch({ type: 'open', city: c })
  } catch (e) {
    problem(e)
  }
}
export function boot(canvas: HTMLCanvasElement) {
  const fatal = (failure: string) => set({ failure })
  try {
    view = createRenderer(
      canvas,
      input,
      (n) => set({ jam: n.jam, lines: n.lines, cars: n.routes.length }),
      fatal,
    )
    worker = new Worker(new URL('./sim.worker.ts', import.meta.url), { type: 'module' })
    worker.onerror = (e) => fatal('模拟进程中断 · ' + e.message)
    worker.onmessage = ({ data }: MessageEvent<Response>) => {
      if ('motion' in data) {
        const { report } = data.motion
        if (report) set({ traffic: report, jam: report.jam, cars: report.active })
        view.motion(data.motion)
        return
      }
      if ('error' in data) {
        toast(data.error)
        return
      }
      const city: City = { ...data.summary, lots: data.lots ?? get().city!.lots }
      set({ city, stats: data.stats })
      if (data.lots) {
        try {
          view.rebuild(city, data.routing, data.reset)
          view.select(get().selected)
        } catch (e) {
          console.error(e)
          fatal('地图构建失败 · ' + String(e))
        }
      }
      if (data.reset) {
        configure({ speed: 1 })
        toast('欢迎来到' + city.name)
      }
      if (data.message) toast(data.message)
      if (data.lots || data.message || city.tick % 5 === 0) void persist(city)
    }
    const search = new URLSearchParams(location.search),
      demo = search.has('demo'),
      fresh = search.has('fresh')
    const blank = () => createCity('临海新城', 0)
    const fallback = () => (demo ? createCity('澜湾市', 0, true) : blank())
    db.load()
      .then((c) => {
        const target = c && !fresh ? c : fallback()
        set({ advisor: target.pop < 100 })
        dispatch({ type: 'open', city: target })
      })
      .catch((e) => {
        canSave = false
        problem(e)
        const target = fallback()
        set({ advisor: target.pop < 100 })
        dispatch({ type: 'open', city: target })
      })
    window.addEventListener('pagehide', () => {
      const c = get().city
      if (c) void persist(c)
    })
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (get().panel) set({ panel: null })
        else if (get().shape && get().anchor) {
          set({ anchor: get().endpoint ? get().anchor : null, endpoint: undefined, hint: '' })
          view.preview([], true)
        } else tool('inspect')
        return
      }
      if (e.target instanceof HTMLInputElement || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return
      if (['new', 'files', 'help'].includes(get().panel ?? '')) return
      if (e.code === 'Space') {
        e.preventDefault()
        configure({ speed: get().speed ? 0 : 1 })
      }
      if (['1', '2', '3'].includes(e.key)) configure({ speed: [1, 2, 4][Number(e.key) - 1] })
      if (e.code === 'KeyR') tool('road')
      if (e.code === 'KeyB') tool('remove')
      if (e.code === 'KeyH') camera('reset')
    })
    if (import.meta.env.DEV || location.search.includes('debug'))
      Object.assign(window, {
        metroStats: () => ({
          ...view.metrics(),
          spans: Object.values(get().city?.projects ?? {}).flatMap((p) =>
            p.design.type === 'curve' && p.design.span ? [p.design.span] : [],
          ),
          joins: Object.values(get().city?.projects ?? {}).reduce(
            (n, p) => n + (p.design.type === 'curve' ? (p.design.joins?.length ?? 0) : 0),
            0,
          ),
          ramps: Object.values(get().city?.projects ?? {}).flatMap((p) =>
            p.design.type === 'clover' ? Object.values(p.design.ramps ?? {}) : [],
          ),
          signals: Object.values(get().city?.lots ?? {})
            .filter((l) => l.timing)
            .map((l) => l.timing),
          projects: Object.keys(get().city?.projects ?? {}).length,
          changes: get().traffic?.changes,
          rerouted: get().traffic?.rerouted,
          housed: get().traffic?.residents.housed,
          drivers: get().traffic?.residents.driving,
          walking: get().traffic?.residents.walking,
          journeys: get().traffic?.residents.completed,
          watched: get().traffic?.watched?.id,
          onRamp: get().traffic?.onRamp,
          inner: get().traffic?.inner,
          parallel: get().traffic?.parallel,
          queued: get().traffic?.queued,
          completed: get().traffic?.completed,
          meanSpeed: get().traffic?.meanSpeed,
          tick: get().city?.tick,
          lotCount: Object.keys(get().city?.lots ?? {}).length,
          pop: get().city?.pop,
          cash: get().city?.cash,
        }),
      })
  } catch (e) {
    fatal('WebGL2 初始化失败，请检查浏览器硬件加速。' + String(e))
  }
}

export const center = () => view.center()
export function travel(p: Cell) {
  view.travel(p)
  set({ anchor: null, endpoint: undefined, selected: null, panel: null, hint: '' })
  view.select(null)
  view.preview([], true)
  if (get().tool === 'move' || get().navigation) tool('inspect')
}
