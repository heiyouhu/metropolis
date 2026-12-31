import { projects, layout } from './alignments'
import { key, neighbors } from './world'
import type { City, Lot, Kind, Stats } from './index'
export type DailyReport = {
  day: number
  cash: number
  pop: number
  income: number
  upkeep: number
  profit: number
  employment: number
}
export const business = (l: Lot) => l.kind === 'shop' || l.kind === 'plant' || l.kind === 'office'
export const units = (l: Lot) => [0, 1, 3, 7][l.level]
export function positions(l: Lot) {
  if (l.kind === 'road' || l.kind === 'home' || l.kind === 'park') return 0
  return business(l) ? units(l) * (l.kind === 'shop' ? 24 : l.kind === 'plant' ? 45 : 38) : 8
}
// Labor markets are connected components of streets. Direction affects journeys,
// not the component calculation. Stations join the markets along rail corridors.
export function markets(c: City) {
  const parent = new Map<string, string>()
  const root = (k: string): string => {
    let r = k
    while (parent.has(r) && parent.get(r) !== r) r = parent.get(r)!
    parent.set(k, r)
    return r
  }
  const union = (a: string, b: string) => {
    parent.set(root(a), root(b))
  }
  const lots = Object.values(c.lots)
  for (const l of lots)
    if (l.kind === 'road' && !l.part && !l.deck) {
      const k = key(l)
      root(k)
      for (const n of [
        { x: l.x - 1, z: l.z },
        { x: l.x, z: l.z - 1 },
      ])
        if (c.lots[key(n)]?.kind === 'road' && !c.lots[key(n)].part && !c.lots[key(n)].deck)
          union(k, key(n))
    }
  for (const [, p] of projects(c)) {
    const ports = layout(p.design).ports
    if (p.design.type === 'clover' && p.design.ramps) {
      for (const path of layout(p.design).paths) union(key(path[0]), key(path.at(-1)!))
    } else for (const g of ports.slice(1)) union(key(ports[0]), key(g))
  }
  const gate = (l: Lot) =>
    neighbors(l)
      .map(key)
      .find((k) => parent.has(k) && !c.lots[k]?.deck)
  const first: Partial<Record<Kind, string>> = {}
  for (const l of lots)
    if (l.kind === 'metro' || l.kind === 'rail') {
      const k = gate(l)
      if (!k) continue
      const prev = first[l.kind]
      if (prev) union(k, prev)
      first[l.kind] = k
    }
  const regions = new Map<string, { jobs: number; capacity: number }>()
  const zone: Record<string, string> = {}
  for (const l of lots) {
    if (l.kind === 'road' || l.kind === 'park') continue
    const k = gate(l)
    if (!k) continue
    const r = root(k)
    zone[key(l)] = r
    if (!regions.has(r)) regions.set(r, { jobs: 0, capacity: 0 })
    const market = regions.get(r)!
    market.jobs += positions(l)
    if (l.kind === 'home') market.capacity += units(l) * 32
  }
  return { regions, zone }
}
export type Markets = ReturnType<typeof markets>
export function labor(workers: number, capacity: number, markets: Markets) {
  let employed = 0,
    allocated = 0,
    beds = 0
  const fill: Record<string, number> = {}
  for (const [k, region] of markets.regions) {
    beds += region.capacity
    const available = Math.round((workers * beds) / Math.max(1, capacity))
    const used = Math.min(region.jobs, available - allocated)
    fill[k] = used / Math.max(1, region.jobs)
    employed += used
    allocated = available
  }
  return { employed, fill }
}
export function accounts(l: Lot, fill: number, pop: number, utility: number, tax: number) {
  const jobs = positions(l),
    staff = Math.round(jobs * fill)
  const demand =
    l.kind === 'shop'
      ? Math.min(1, 0.5 + pop / Math.max(40, jobs * 3))
      : l.kind === 'office'
        ? 0.9
        : 0.82
  const sales = Math.round(staff * demand * (0.6 + 0.4 * utility) * 14)
  const expenses = staff * 6 + units(l) * 13
  const levy = Math.round((Math.max(0, sales - expenses) * tax) / 100)
  return { sales, expenses, levy, profit: sales - expenses - levy, jobs, staff }
}
export function describe(c: City, l: Lot, s: Stats) {
  const market = markets(c)
  return accounts(l, s.fill[market.zone[key(l)]] ?? 0, c.pop, s.utilities, c.tax)
}
