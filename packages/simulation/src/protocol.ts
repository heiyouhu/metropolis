import type { City, Edit, Stats } from './index'
import type { Network } from './network'

// Portable data-only boundary. Renderers consume snapshots and submit commands.
export type Command =
  | { type: 'watch'; index: number }
  | { type: 'open'; city: City }
  | { type: 'speed'; speed: number }
  | { type: 'edit'; edit: Edit }
export type Snapshot = {
  summary: Omit<City, 'lots'>
  stats: Stats
  reset: boolean
  message: string
} & ({ lots: City['lots']; routing: Network } | { lots: null; routing: null })
export type Response = { motion: import('./mobility').Motion } | Snapshot | { error: string }
