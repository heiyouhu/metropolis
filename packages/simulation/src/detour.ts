import { key } from './world'
import { dist, type Waypoint } from './alignments'
import type { laneRouter } from './lanes'
// Search from the current directed lane, pinning the first edge. Drivers
// cannot teleport to a parallel road, reverse or revisit a cleared link.
export function detour(
  find: ReturnType<typeof laneRouter>,
  points: Waypoint[],
  index: number,
  lane: number,
  pressure: Record<string, number>,
) {
  const current = points[index],
    next = points[index + 1],
    end = points.at(-1)!
  if (current.project || next.project || index + 3 >= points.length) return
  let hot = false
  for (let j = index + 2; j < Math.min(index + 14, points.length - 1); j++)
    if ((pressure[key(points[j])] ?? 0) >= 12) {
      hot = true
      break
    }
  if (!hot) return
  const plan = find(current, end, pressure, lane, false, next)
  if (plan.points.length < 3) return
  const past = new Set(points.slice(0, index).map(key))
  if (plan.points.some((p) => past.has(key(p)))) return
  // Require a tangible queue saving, not just an equal-cost lane tie.
  function loss(p: Waypoint[], start: number) {
    let cost = 0
    for (let i = start + 1; i < p.length; i++)
      cost += dist(p[i - 1], p[i]) * 5 + Math.min(15, (pressure[key(p[i])] ?? 0) / 2)
    return cost
  }
  if (loss(points, index) - loss(plan.points, 0) < 4) return
  return plan
}
