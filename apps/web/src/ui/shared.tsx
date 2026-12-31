import { useId, type CSSProperties, type ReactNode } from 'react'
import {
  Building2,
  BusFront,
  Construction,
  Droplets,
  Factory,
  FireExtinguisher,
  Hospital,
  House,
  Landmark,
  MousePointer2,
  Move,
  Road,
  School,
  Shield,
  Store,
  Trees,
  TrainFront,
  TrainFrontTunnel,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { catalogue, type Kind } from '@metro/simulation'
import { panel, type Tool } from '../session'

export const toolIcons: Record<Tool, LucideIcon> = {
  inspect: MousePointer2,
  road: Road,
  home: House,
  shop: Store,
  plant: Factory,
  park: Trees,
  office: Building2,
  monument: Landmark,
  police: Shield,
  fire: FireExtinguisher,
  hospital: Hospital,
  school: School,
  power: Zap,
  water: Droplets,
  bus: BusFront,
  rail: TrainFront,
  metro: TrainFrontTunnel,
  remove: Construction,
  move: Move,
}

export const names: Record<Tool, string> = {
  ...(Object.fromEntries(Object.entries(catalogue).map(([k, v]) => [k, v.name])) as Record<
    Kind,
    string
  >),
  inspect: '选择',
  remove: '拆除',
  move: '搬迁',
}

export const fmt = (n: number) => n.toLocaleString('en-US')
export const signed = (v: number) => (v >= 0 ? '+' : '−') + fmt(Math.abs(v))
export const money = (n: number) => '¥' + fmt(Math.abs(n))

export function stageOf(pop: number) {
  if (pop < 100) return { name: '初建阶段', hint: '第一笔由你落下' }
  if (pop < 1000) return { name: '新兴村落', hint: '街道正在成形' }
  if (pop < 5000) return { name: '成长小镇', hint: '烟火气渐浓' }
  if (pop < 20000) return { name: '活力城镇', hint: '街区开始繁荣' }
  return { name: '区域都会', hint: '天际线已经展开' }
}

export const tint = (color: string, alpha = '24'): CSSProperties =>
  ({ '--tool': color, '--tool-soft': color + alpha, '--tool-ghost': color + '12' }) as CSSProperties

export function cx(...items: (string | false | null | undefined)[]) {
  return items.filter(Boolean).join(' ')
}

export function IconBtn({
  name,
  icon: Icon,
  click,
  active = false,
  className = '',
}: {
  name: string
  icon: LucideIcon
  click: () => void
  active?: boolean
  className?: string
}) {
  return (
    <button
      className={cx('icon-btn', active && 'active', className)}
      aria-label={name}
      title={name}
      onClick={click}
    >
      <Icon size={18} strokeWidth={1.9} />
    </button>
  )
}

export function rows(items: Record<string, ReactNode>) {
  return Object.entries(items).map(([label, value]) => (
    <div className="row" key={label}>
      <span>{label}</span>
      <b>{value}</b>
    </div>
  ))
}

export function Card({
  title,
  eyebrow,
  children,
  place = 'popup',
  close,
  className = '',
}: {
  title: string
  eyebrow?: string
  children: ReactNode
  place?: string
  close?: () => void
  className?: string
}) {
  return (
    <section className={cx('surface card', place, className)} aria-label={title}>
      <div className="card-head">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h3>{title}</h3>
        </div>
        <IconBtn name="关闭" icon={X} click={close ?? (() => panel(null))} />
      </div>
      {children}
    </section>
  )
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <span className="eyebrow">{children}</span>
}

export function Dialog({
  title,
  eyebrow,
  children,
  className = '',
  onClose,
}: {
  title: string
  eyebrow?: string
  children: ReactNode
  className?: string
  onClose: () => void
}) {
  const id = useId()
  return (
    <section
      className={cx('dialog surface', className)}
      role="dialog"
      aria-modal="true"
      aria-labelledby={id}
    >
      <div className="dialog-head">
        <div>
          {eyebrow && <span className="eyebrow">{eyebrow}</span>}
          <h2 id={id}>{title}</h2>
        </div>
        <button className="icon-btn dialog-close" aria-label="关闭" title="关闭" onClick={onClose}>
          <X size={19} />
        </button>
      </div>
      {children}
    </section>
  )
}
