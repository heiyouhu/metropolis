import { hash } from './world'
import type { Lot } from './index'
export type Timing = { cycle: number; east: number; offset: number; leftEW?: number; leftNS?: number }
export const clearance = 0.7
export const throughTime = (v: Timing) =>
  v.cycle -
  2 * clearance -
  (v.leftEW ? v.leftEW + clearance : 0) -
  (v.leftNS ? v.leftNS + clearance : 0)
export const validTiming = (v: Timing) =>
  !!v &&
  [v.cycle, v.east, v.offset].every(Number.isInteger) &&
  v.cycle >= 8 &&
  v.cycle <= 90 &&
  v.east >= 20 &&
  v.east <= 80 &&
  v.offset >= 0 &&
  v.offset < v.cycle &&
  [v.leftEW, v.leftNS].every((n) => n === undefined || (Number.isInteger(n) && n >= 0 && n <= 20)) &&
  throughTime(v) >= 4
export function timing(l: Lot): Timing {
  return l.timing ?? { cycle: 12, east: 50, offset: hash(l.x, l.z, 44) * 12 }
}
// 0/1 through, 2 all red, 3/4 protected left. A zero-length left phase
// permits that approach to turn during its regular green.
export function phaseInfo(l: Lot, time: number) {
  const t = timing(l),
    { cycle, east, offset, leftEW = 0, leftNS = 0 } = t
  let now = (time + offset) % cycle
  const usable = throughTime(t),
    green = (usable * east) / 100
  if (l.control === 'yield') return { phase: -1, remaining: 0, green }
  for (let i = 0; i < 4; i++) {
    const span = i === 0 ? green : i === 1 ? leftEW : i === 2 ? usable - green : leftNS
    if (!span) continue
    if (now < span)
      return { phase: i === 0 ? 0 : i === 1 ? 3 : i === 2 ? 1 : 4, remaining: span - now, green }
    now -= span
    if (now < clearance) return { phase: 2, remaining: clearance - now, green }
    now -= clearance
  }
  return { phase: 2, remaining: 0, green }
}
export const signalPhase = (l: Lot, time: number) => phaseInfo(l, time).phase
export function allows(l: Lot, time: number, axis: number, turn: number) {
  const protectedLeft = turn < 0 && (axis === 0 ? l.timing?.leftEW : l.timing?.leftNS)
  return l.control === 'yield' || signalPhase(l, time) === axis + (protectedLeft ? 3 : 0)
}
