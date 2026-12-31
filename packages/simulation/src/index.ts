import { checkRamp, connect, connection, modifyRamp, type RampEdit } from './engineering'
import { validTiming, type Timing } from './timing'
export * from './engineering'
export * from './timing'
import {
  acceptable,
  layout,
  construct,
  estimate,
  portAt,
  portCount,
  validProjects,
  type Design,
  type Project,
} from './alignments'
export * from './alignments'
import { corridor } from './plan'
export { regionCity } from './regionCity'
import { hash, key, neighbors, path, terrain, type Cell } from './world'
import { markets, positions, labor, accounts, business, type DailyReport } from './economy'
export * from './economy'
export * from './world'
export * from './network'
export * from './mobility'
export const catalogue = {
  road: { name: '道路', cost: 100 },
  home: { name: '住宅', cost: 800 },
  shop: { name: '商业', cost: 1200 },
  plant: { name: '工业', cost: 1600 },
  park: { name: '公园', cost: 500 },
  office: { name: '办公', cost: 2200 },
  monument: { name: '观景塔', cost: 8500 },
  police: { name: '警察局', cost: 2200 },
  fire: { name: '消防站', cost: 2400 },
  hospital: { name: '医院', cost: 3200 },
  school: { name: '学校', cost: 2600 },
  power: { name: '发电站', cost: 4000 },
  water: { name: '水厂', cost: 2600 },
  bus: { name: '公交站', cost: 450 },
  metro: { name: '地铁站', cost: 3200 },
  rail: { name: '火车站', cost: 5200 },
}
export type Kind = keyof typeof catalogue
export const modes = {
  normal: '双向路',
  boulevard: '林荫大道',
  oneway: '单行道',
  highway: '高速路',
  flyover: '立交桥',
  tunnel: '隧道',
}
export type Mode = keyof typeof modes
export type Lot = Cell & {
  deck?: number
  timing?: Timing
  part?: string
  ports?: number
  under?: string
  limit?: number
  control?: 'signal' | 'yield'
  mode?: Mode
  dir?: number
  kind: Kind
  level: number
  born: number
}
export type City = {
  projects?: Record<string, Project>
  congestion?: number
  history: DailyReport[]
  version: 1
  name: string
  seed: number
  lots: Record<string, Lot>
  cash: number
  pop: number
  tick: number
  tax: number
}
export type Edit =
  | Design
  | RampEdit
  | { type: 'join'; at: Cell }
  | { type: 'build'; kind: Kind; at: Cell; end?: Cell; mode?: Mode; upgrade?: boolean; avoid?: boolean }
  | { type: 'remove'; at: Cell }
  | { type: 'regulate'; at: Cell; timing?: Timing | null; limit?: number; control?: 'signal' | 'yield' }
  | { type: 'move'; at: Cell; from: Cell }
  | { type: 'tax'; rate: number }
export type Stats = ReturnType<typeof stats>
export const day = (c: City) => Math.floor(c.tick / 24)
export const linked = (lots: City['lots'], c: Cell) =>
  neighbors(c).some((p) => lots[key(p)]?.kind === 'road' && !lots[key(p)].part && !lots[key(p)].deck)
export function createCity(name: string, seed: number, demo = false): City {
  const c: City = {
    history: [],
    version: 1,
    name: name.trim().slice(0, 16) || '新城',
    seed,
    lots: {},
    cash: 80000,
    pop: 0,
    tick: 8,
    tax: 10,
  }
  if (!demo) return c
  const put = (x: number, z: number, kind: Kind, level = 1) => {
    if (terrain({ x, z }, seed) === '陆地' || kind === 'road')
      c.lots[key({ x, z })] = { x, z, kind, level, born: 0 }
  }
  for (let x = -16; x <= 6; x++)
    for (let z = -15; z <= 12; z++) {
      if (terrain({ x, z }, seed) !== '陆地') continue
      if (z % 3 === 0 || [-16, -11, -6, -1, 4].includes(x)) put(x, z, 'road')
    }
  for (let x = 5; x <= 26; x++) put(x, -6, 'road')
  for (let x = -15; x <= 6; x++)
    for (let z = -14; z < 12; z++) {
      if (c.lots[key({ x, z })] || !linked(c.lots, { x, z })) continue
      const r = hash(x, z, 2),
        d = Math.hypot(x - 1, z + 2),
        fringe = Math.max(-x - 10, Math.abs(z) - 7, 0)
      if (hash(x, z, 8) < 0.035 + fringe * 0.102 || (z > 5 && x >= 1 && x <= 3)) continue
      const kind: Kind =
        r < 0.11 ? 'park' : x < -9 && z < -4 ? 'plant' : r < (d < 4 ? 0.76 : 0.29) ? 'shop' : 'home'
      const level =
        kind === 'park' ? 1 : kind === 'plant' ? 2 : d < 4.7 ? 3 : d < 8 && hash(x, z, 9) > 0.36 ? 2 : 1
      put(x, z, kind, level)
    }
  for (const [i, kind] of (
    [
      'police',
      'fire',
      'school',
      'hospital',
      'power',
      'water',
      'bus',
      'bus',
      'office',
      'monument',
      'metro',
      'metro',
      'rail',
      'rail',
    ] as Kind[]
  ).entries()) {
    const [x, z] = [
      [-5, 4],
      [-7, 1],
      [-4, -5],
      [3, 4],
      [-12, -8],
      [-10, 4],
      [-3, 1],
      [3, -5],
      [2, -1],
      [6, 1],
      [-5, 2],
      [1, -4],
      [-10, -11],
      [-5, -11],
    ][i]
    put(x, z, kind, kind === 'office' ? 3 : 1)
  }
  c.cash = 328450
  c.pop = Math.round(stats(c).capacity * 0.84)
  return c
}
export function stats(c: City, market = markets(c)) {
  const service: Partial<Record<Kind, number>> = {}
  let offices = 0,
    fees = 0
  let capacity = 0,
    jobs = 0,
    roads = 0,
    parks = 0,
    industry = 0,
    shops = 0,
    offline = 0,
    homes = 0
  for (const l of Object.values(c.lots)) {
    if (l.kind === 'road') {
      roads++
      fees += l.mode && l.mode !== 'normal' ? 2 : 0
      continue
    }
    if (l.kind === 'park') {
      parks++
      continue
    }
    if (!linked(c.lots, l)) {
      offline++
      continue
    }
    const units = [0, 1, 3, 7][l.level]
    jobs += positions(l)
    if (l.kind === 'home') {
      capacity += 32 * units
      homes++
    }
    if (l.kind === 'plant') {
      industry++
    }
    if (l.kind === 'shop') {
      shops++
    }
    if (l.kind === 'office') {
      offices++
    }
    if (!['home', 'plant', 'shop', 'office'].includes(l.kind)) {
      service[l.kind] = (service[l.kind] ?? 0) + 1
      fees += Math.round(catalogue[l.kind].cost * 0.005)
    }
  }
  const workers = Math.ceil(c.pop * 0.52),
    { employed, fill } = labor(workers, capacity, market)
  const need = Math.ceil(c.pop / 8000)
  const utilities = Math.min(
    1,
    (400 + 8000 * Math.min(service.power ?? 0, service.water ?? 0)) / Math.max(1, c.pop),
  )
  const coverage =
    ['police', 'fire', 'school', 'hospital'].reduce(
      (n, k) => n + Math.min(1, (service[k as Kind] ?? 0) / Math.max(1, need)),
      0,
    ) * 25
  const transit = ['bus', 'metro', 'rail'].reduce(
    (a, k) => a + Math.max(0, (service[k as Kind] ?? 0) - 1),
    0,
  )
  const happiness = Math.max(
    5,
    Math.min(
      100,
      Math.round(
        68 +
          coverage * 0.12 +
          Math.min(8, transit * 2 + (service.monument || 0) * 3) -
          (1 - utilities) * 32 +
          Math.min(19, (parks * 110) / Math.max(1, homes)) -
          Math.min(22, (industry * 60) / Math.max(1, homes)) -
          (workers ? 1 - employed / workers : 0) * 24 -
          (c.tax - 10) * 3 -
          Math.max(0, (c.congestion ?? 0) - 15) * 0.21,
      ),
    ),
  )
  let profit = 0,
    companyTax = 0,
    unprofitable = 0
  for (const [k, zone] of Object.entries(market.zone)) {
    const l = c.lots[k]
    if (!business(l)) continue
    const a = accounts(l, fill[zone], c.pop, utilities, c.tax)
    profit += a.profit
    companyTax += a.levy
    if (a.profit < 0) unprofitable++
  }
  const income = Math.round(((c.pop * 0.14 + employed * 0.21) * c.tax) / 10) + companyTax
  const upkeep = fees + roads + parks * 5 + industry * 2
  const target = Math.round(
    Math.min(capacity * (0.48 + happiness * 0.0052), capacity * 0.22 + jobs * 1.65 + 20),
  )
  return {
    profit,
    companyTax,
    unprofitable,
    fill,
    service,
    utilities,
    coverage,
    offices,
    families: Math.ceil(c.pop / 2.6),
    salary: employed * 68,
    roads,
    parks,
    capacity,
    jobs,
    workers,
    employed,
    industry,
    homes,
    shops,
    offline,
    happiness,
    income,
    upkeep,
    net: income - upkeep,
    target,
  }
}
export function quote(c: City, e: Edit) {
  const fail = (error: string) => ({ error, cost: 0, cells: [] as Cell[] })
  if (e.type === 'ramp') return checkRamp(c, e)
  if (e.type === 'join')
    return !connection(c, e.at)
      ? fail('请选择离端点至少 2 格的地面曲线中心')
      : c.cash < 120
        ? fail('资金不足')
        : { error: '', cost: 120, cells: [e.at] }
  if (e.type === 'clover') return e.ramps ? fail('请先建造基础工程') : estimate(c, e)
  if (e.type === 'curve') {
    if (e.joins) return fail('请先建造基础工程')
    if (!acceptable(e)) return estimate(c, e)
    const attachment = [e.at, e.end].filter((p) => c.lots[key(p)]?.part)
    if (!attachment.length) return estimate(c, e)
    // Stage both cuts before pricing. Rejected curves must not alter either road.
    const draft: City = { ...c, lots: { ...c.lots }, projects: { ...c.projects } }
    for (const p of attachment) {
      const id = draft.lots[key(p)]?.part
      if (!id || !connection(draft, p)) return fail('接口须位于地面曲线中心')
      draft.projects![id] = { ...draft.projects![id] }
      draft.lots[key(p)] = { ...draft.lots[key(p)] }
      connect(draft, p)
      draft.cash -= 120
    }
    const q = estimate(draft, e)
    return q.error ? q : { ...q, cost: q.cost + attachment.length * 120 }
  }
  if (e.type === 'tax')
    return Number.isInteger(e.rate) && e.rate >= 5 && e.rate <= 20
      ? { error: '', cost: 0, cells: [] }
      : fail('税率须为 5–20%')
  const cells =
    e.type === 'build' && e.kind === 'road'
      ? e.avoid && !e.upgrade
        ? corridor(c, e.at, e.end ?? e.at, e.mode)
        : path(e.at, e.end ?? e.at)
      : [e.at]
  if (!cells.length)
    return fail(e.type === 'build' && e.avoid ? '找不到可建设的路线' : '超出可建设边界')
  if (e.type === 'regulate') {
    if (c.lots[key(e.at)]?.kind !== 'road') return fail('请选择道路')
    if (e.timing !== undefined && e.timing !== null && !validTiming(e.timing))
      return fail('信号周期、绿灯比例或偏移无效')
    if (e.limit !== undefined && ![30, 40, 50, 60, 70, 90].includes(e.limit)) return fail('限速无效')
    return { error: '', cost: 0, cells }
  }
  if (e.type === 'remove') {
    const l = c.lots[key(e.at)]
    if (l?.part && Object.values(c.lots).some((cell) => cell.part === l.part && cell.under))
      return fail('请先拆除上层桥面')
    if (l?.part)
      return {
        error: '',
        cost: -Math.floor(c.projects![l.part].price * 0.4),
        cells: Object.values(c.lots).filter((a) => a.part === l.part),
      }
    if (l?.under) return fail('请先拆除上方高架')
    if (l && portAt(c, key(l))) return fail('请先拆除相连的曲线或立交')
    return l
      ? { error: '', cost: -Math.round(catalogue[l.kind].cost * 0.5), cells }
      : fail('这里没有可拆除的设施')
  }
  const source = e.type === 'move' ? c.lots[key(e.from)] : null
  if (e.type === 'move' && (!source || source.kind === 'road')) return fail('请选择建筑')
  const kind = e.type === 'build' ? e.kind : source!.kind
  let cost = 0
  const released = new Set<string>()
  if (e.type === 'build' && kind === 'road' && !e.upgrade) {
    for (const end of [cells[0], cells.at(-1)!]) {
      if (c.lots[key(end)]?.part) for (const k of connection(c, end)?.release ?? []) released.add(k)
    }
  }
  for (const p of cells) {
    const old = released.has(key(p)) ? undefined : c.lots[key(p)],
      ground = terrain(p, c.seed)
    if (old?.deck) return fail('请用自由立交连接同层接口')
    if (old?.part) {
      if (
        e.type === 'build' &&
        kind === 'road' &&
        !e.upgrade &&
        (p === cells[0] || p === cells.at(-1)) &&
        connection(c, p)
      ) {
        if (
          p !== cells[0] &&
          c.lots[key(cells[0])]?.part === old.part &&
          Math.hypot(cells[0].x - p.x, cells[0].z - p.z) < 1.9
        )
          return fail('接点距离太近')
        cost += 120
        continue
      }
      return fail('请连接地面曲线中心或专用路段端点')
    }
    if (e.type === 'build' && e.upgrade && kind === 'road') {
      if ((old?.under || portAt(c, key(p))) && ['oneway', 'flyover', 'tunnel'].includes(e.mode ?? ''))
        return fail('接口须保留双向通行')
      if (old?.kind !== 'road') return fail('改建路径必须全是道路')
      if (ground === '山地' && e.mode !== 'tunnel') return fail('山体内必须保留隧道')
      if (e.mode === 'oneway' || (old.mode ?? 'normal') !== (e.mode ?? 'normal')) cost += 75
      continue
    }
    if (old?.kind === 'road' && kind === 'road') continue
    if (old) return fail('地块已被占用')
    if (ground === '山地' && kind === 'road' && e.type === 'build' && e.mode === 'tunnel') {
      cost += 550
      continue
    }
    if (ground !== '陆地' && !(ground === '水域' && kind === 'road')) return fail(ground + '不可建造')
    if (kind !== 'road' && kind !== 'park' && !linked(c.lots, p)) return fail('请紧邻道路建造')
    cost += source
      ? 100
      : catalogue[kind].cost *
        (ground === '水域' ? 4 : e.type === 'build' && e.mode && e.mode !== 'normal' ? 2 : 1)
  }
  if (cost > c.cash) return fail('资金不足，请调整税率或拆除闲置设施')
  return { error: '', cost, cells }
}
// Only the simulation owner mutates a city. Preflight validates the entire route.
export function apply(c: City, e: Edit) {
  const q = quote(c, e)
  if (q.error) return q
  if (e.type === 'join') connect(c, e.at)
  if (e.type === 'ramp') modifyRamp(c, e, q.cells)
  if (e.type === 'regulate') {
    const l = c.lots[key(e.at)]
    if (l.part && e.limit !== undefined) {
      c.projects![l.part].limit = e.limit
      for (const a of Object.values(c.lots)) if (a.part === l.part) a.limit = e.limit
    } else if (e.limit !== undefined) l.limit = e.limit
    if (e.control) l.control = e.control
    if (e.timing === null) delete l.timing
    else if (e.timing) l.timing = e.timing
  }
  if (e.type === 'tax') c.tax = e.rate
  if (e.type === 'curve') for (const g of [e.at, e.end]) if (c.lots[key(g)]?.part) connect(c, g)
  if (e.type === 'curve' || e.type === 'clover') construct(c, e, q.cells, q.cost)
  if (e.type === 'remove') {
    const id = c.lots[key(e.at)].part
    for (const p of q.cells) delete c.lots[key(p)]
    if (id) {
      for (const l of Object.values(c.lots)) if (l.under === id) delete l.under
      for (const l of c.projects![id].replaced) c.lots[key(l)] = l
      for (const g of layout(c.projects![id].design).ports) {
        const l = c.lots[key(g)]
        const n = (l.ports ?? 0) - portCount(c.projects![id].design, g)
        if (n > 0) l.ports = n
        else if (l.deck) delete c.lots[key(g)]
        else delete l.ports
      }
      delete c.projects![id]
    }
  }
  if (e.type === 'move') {
    const lot = c.lots[key(e.from)]
    delete c.lots[key(e.from)]
    c.lots[key(e.at)] = { ...lot, x: e.at.x, z: e.at.z }
  }
  if (e.type === 'build' && e.kind === 'road')
    for (const p of [q.cells[0], q.cells.at(-1)!]) if (c.lots[key(p)]?.part) connect(c, p)
  if (e.type === 'build')
    for (const [i, { x, z }] of q.cells.entries()) {
      const n = q.cells[i + 1],
        p = q.cells[i - 1]
      const dir = neighbors({ x, z }).findIndex((a) =>
        n ? key(a) === key(n) : p && a.x === 2 * x - p.x && a.z === 2 * z - p.z,
      )
      if (e.upgrade && e.kind === 'road') {
        const old = c.lots[key({ x, z })]
        if (e.mode === 'oneway' || (old.mode ?? 'normal') !== (e.mode ?? 'normal')) {
          old.mode = e.mode
          old.dir = Math.max(0, dir)
          delete old.limit
        }
        continue
      }
      c.lots[key({ x, z })] ??= {
        x,
        z,
        kind: e.kind,
        level: 1,
        born: day(c),
        mode: e.kind === 'road' ? e.mode : undefined,
        dir: Math.max(0, dir),
      }
    }
  c.cash -= q.cost
  return q
}
export function step(c: City, market = markets(c)) {
  c.tick++
  const s = stats(c, market),
    diff = s.target - c.pop
  c.pop += Math.sign(diff) * Math.ceil(Math.abs(diff) * 0.034)
  if (c.tick % 24 !== 0) return false
  c.cash += s.net
  c.history ??= []
  c.history.push({
    day: day(c),
    pop: c.pop,
    cash: c.cash,
    income: s.income,
    upkeep: s.upkeep,
    profit: s.profit,
    employment: s.employed,
  })
  if (c.history.length > 30) c.history.shift()
  let changed = false
  for (const l of Object.values(c.lots)) {
    if (!['shop', 'home', 'office', 'plant'].includes(l.kind) || l.level >= 3 || !linked(c.lots, l))
      continue
    if (
      business(l) &&
      accounts(l, s.fill[market.zone[key(l)]] ?? 0, c.pop, s.utilities, c.tax).profit <= 0
    )
      continue
    if (
      s.happiness >= 72 &&
      day(c) - l.born >= 8 * l.level &&
      district(c, l).value >= 30 &&
      hash(l.x, l.z, day(c)) < 0.09 &&
      c.pop > s.capacity * 0.6
    ) {
      l.level++
      l.born = day(c)
      changed = true
    }
  }
  return changed
}
export function valid(c: City): boolean {
  return (
    !!c &&
    c.version === 1 &&
    (c.congestion === undefined ||
      (Number.isFinite(c.congestion) && c.congestion >= 0 && c.congestion <= 100)) &&
    typeof c.name === 'string' &&
    !!c.lots &&
    typeof c.lots === 'object' &&
    !Array.isArray(c.lots) &&
    [c.seed, c.cash, c.pop, c.tick, c.tax].every(Number.isSafeInteger) &&
    c.tick >= 0 &&
    c.pop >= 0 &&
    c.tax >= 5 &&
    c.tax <= 20 &&
    (!c.history ||
      (Array.isArray(c.history) &&
        c.history.length <= 30 &&
        c.history.every(
          (h) =>
            h &&
            [h.day, h.pop, h.cash, h.income, h.upkeep, h.profit, h.employment].every(
              Number.isSafeInteger,
            ),
        ))) &&
    Object.entries(c.lots).every(
      ([k, l]) =>
        !!l &&
        key(l) === k &&
        terrain(l, c.seed) !== '界外' &&
        Object.hasOwn(catalogue, l.kind) &&
        [1, 2, 3].includes(l.level) &&
        Number.isInteger(l.born) &&
        (!l.mode || Object.hasOwn(modes, l.mode)) &&
        (l.timing === undefined || validTiming(l.timing)) &&
        (!l.control || ['signal', 'yield'].includes(l.control)) &&
        (l.limit === undefined || [30, 40, 50, 60, 70, 90].includes(l.limit)),
    ) &&
    validProjects(c)
  )
}

export function district(c: City, p: Cell) {
  let pollution = 0,
    noise = 0,
    parks = 0,
    civic = 0
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      const l = c.lots[key({ x: p.x + i, z: p.z + j })]
      if (!l) continue
      const w = Math.max(0, 1 - Math.hypot(i, j) / 5)
      if (['plant', 'power'].includes(l.kind)) pollution += w * 24
      if (l.kind === 'road' || l.kind === 'plant') noise += w * (l.mode === 'highway' ? 13 : 4)
      if (l.kind === 'park' || l.kind === 'monument') parks += w * 18
      if (['school', 'hospital', 'police', 'fire', 'metro'].includes(l.kind)) civic += w * 15
    }
  const value = Math.round(
    Math.min(100, Math.max(1, 48 + parks + civic - pollution * 0.65 - noise * 0.25)),
  )
  return {
    value,
    pollution: Math.max(0, Math.min(100, Math.round(pollution - parks * 0.4))),
    noise: Math.min(100, Math.round(noise)),
  }
}
export type { Command, Snapshot, Response } from './protocol'
export { hubCity } from './hubCity'
export { stackCity } from './stackCity'
