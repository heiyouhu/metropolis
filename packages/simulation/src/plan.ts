import { LIMIT, SIDE, neighbors, key, terrain, path, type Cell } from './world'
import type { City, Mode } from './index'

// Find a low-cost corridor around occupied sites. Prefer reuse, charge for bends,
// and explicitly price bridges and excavated segments in the search.
export function corridor(c: City, start: Cell, end: Cell, mode?: Mode): Cell[] {
  const direct = path(start, end)
  if (!direct.length) return []
  const encode = (x: number, z: number) => (x + LIMIT) * SIDE + z + LIMIT
  const decode = (idx: number) => ({ x: Math.floor(idx / SIDE) - LIMIT, z: (idx % SIDE) - LIMIT })
  const cost = new Map<number, number>(),
    prev = new Map<number, number>()
  const a = encode(start.x, start.z),
    b = encode(end.x, end.z)
  const heuristic = (p: Cell) => 2 * (Math.abs(p.x - end.x) + Math.abs(p.z - end.z))
  const queue: number[][] = []
  cost.set(a, 0)
  queue[heuristic(start)] = [a]
  const seen = new Set<number>()
  for (let t = 0; t < queue.length; t++) {
    const list = queue[t]
    if (!list) continue
    for (const idx of list) {
      if (seen.has(idx)) continue
      seen.add(idx)
      if (idx === b) {
        const result: Cell[] = []
        for (let u: number | undefined = b; u !== undefined; u = prev.get(u)) result.push(decode(u))
        return result.reverse()
      }
      for (const n of neighbors(decode(idx))) {
        const g = terrain(n, c.seed)
        if (g === '界外' || (g === '山地' && mode !== 'tunnel')) continue
        const j = encode(n.x, n.z)
        if (seen.has(j)) continue
        const old = c.lots[key(n)]
        if (old && (old.kind !== 'road' || old.part)) continue
        const bend = idx !== a && idx - (prev.get(idx) ?? idx) !== j - idx
        const amount =
          cost.get(idx)! + (old ? 2 : g === '山地' ? 22 : g === '水域' ? 16 : 4) + (bend ? 3 : 0)
        if (amount >= (cost.get(j) ?? Infinity)) continue
        cost.set(j, amount)
        prev.set(j, idx)
        ;(queue[amount + heuristic(n)] ??= []).push(j)
      }
    }
  }
  return []
}
