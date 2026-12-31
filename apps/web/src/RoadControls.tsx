import { useEffect, useMemo, useRef, useState } from 'react'
import {
  layout,
  rampNames,
  rampLine,
  phaseInfo,
  timing,
  clearance,
  throughTime,
  validTiming,
  quote,
  redesign,
  key,
  dist,
  type Lot,
  type City,
  type Design,
  type RampEdit,
} from '@metro/simulation'
import { edit, showRamp, tool, useGame } from './session'

type RangeProps = {
  name: string
  value: number
  min: number
  max: number
  unit: string
  change: (n: number) => void
}
function Range({ name, value, min, max, unit, change }: RangeProps) {
  return (
    <label className="engine-range">
      <span>
        {name}
        <b>
          {value} {unit}
        </b>
      </span>
      <input
        type="range"
        aria-label={name}
        min={min}
        max={max}
        value={value}
        onChange={(e) => change(Number(e.target.value))}
      />
    </label>
  )
}
export function SignalPanel({ lot }: { lot: Lot }) {
  const time = useGame((s) => s.traffic?.time ?? 0)
  const [draft, set] = useState(() => {
    const t = timing(lot)
    return { ...t, offset: Math.floor(t.offset) }
  })
  const { cycle, east, offset } = draft
  const phase = phaseInfo(lot, time)
  const usable = Math.max(0, throughTime(draft)),
    valid = validTiming(draft)
  const apply = () => edit({ type: 'regulate', at: lot, timing: draft, control: 'signal' })
  const reset = () => {
    edit({ type: 'regulate', at: lot, timing: null })
    set({ cycle: 12, east: 50, offset: Math.floor(timing({ ...lot, timing: undefined }).offset) })
  }
  return (
    <div className="engineering">
      <div className="engine-status">
        当前 · {['东西绿灯', '南北绿灯', '全红清空', '东西左转', '南北左转'][phase.phase]}{' '}
        <strong>{phase.remaining.toFixed(1)} s</strong>
      </div>
      <div className="phase-strip" aria-label="绿灯配比预览">
        <i style={{ flex: (usable * east) / 100 }} />
        <i style={{ flex: clearance }} />
        {draft.leftEW ? (
          <>
            <i style={{ flex: draft.leftEW, background: '#f6be62' }} />
            <i style={{ flex: clearance }} />
          </>
        ) : null}
        <i style={{ background: '#67a9eb', flex: (usable * (100 - east)) / 100 }} />
        <i style={{ flex: clearance }} />
        {draft.leftNS ? (
          <>
            <i style={{ flex: draft.leftNS, background: '#f6be62' }} />
            <i style={{ flex: clearance }} />
          </>
        ) : null}
      </div>
      <div className="phase-legend">
        <span>东西 {((usable * east) / 100).toFixed(1)} s</span>
        <span>南北 {((usable * (100 - east)) / 100).toFixed(1)} s</span>
      </div>
      <Range
        name="信号周期"
        min={8}
        max={90}
        value={cycle}
        unit="秒"
        change={(cycle) => set({ ...draft, cycle, offset: Math.min(cycle - 1, offset) })}
      />
      <Range
        name="东西绿灯占比"
        min={20}
        max={80}
        value={east}
        unit="%"
        change={(east) => set({ ...draft, east })}
      />
      <Range
        name="相位偏移"
        min={0}
        max={cycle - 1}
        value={offset}
        unit="秒"
        change={(offset) => set({ ...draft, offset })}
      />
      <h4>保护左转 · 0 秒随直行放行</h4>
      <Range
        name="东西左转"
        min={0}
        max={20}
        unit="秒"
        value={draft.leftEW ?? 0}
        change={(leftEW) => set({ ...draft, leftEW })}
      />
      <Range
        name="南北左转"
        min={0}
        max={20}
        unit="秒"
        value={draft.leftNS ?? 0}
        change={(leftNS) => set({ ...draft, leftNS })}
      />
      <small>
        {valid ? '每次换向保留 0.7 秒全红，金色为左转' : '请延长周期，至少保留 4 秒直行绿灯'}
      </small>
      <div className="options">
        <button onClick={reset}>默认配时</button>
        <button className="active" disabled={!valid} onClick={apply}>
          应用配时
        </button>
      </div>
    </div>
  )
}
type Clover = Extract<Design, { type: 'clover' }>
export function Ramps({ city, id, d }: { city: City; id: string; d: Clover }) {
  const [idx, pick] = useState(0)
  const [shape, set] = useState<RampEdit['shape']>(() => d.ramps?.[0] ?? { x: 0, z: 0, limit: 40 })
  const [open, toggle] = useState(false)
  const move = useRef(false)
  const old = d.ramps?.[idx] ?? { x: 0, z: 0, limit: 40 }
  const cmd: RampEdit = useMemo(() => ({ type: 'ramp', index: idx, id, shape }), [idx, id, shape])
  const check = useMemo(() => quote(city, cmd), [cmd, city.lots, city.cash])
  const plan = useMemo(() => layout(redesign(city, cmd)!), [cmd, city.lots])
  const arms = plan.strips.filter((s) => s.ramp)
  const side = idx % 2 ? 60 : 180
  const a = rampLine(plan, idx),
    mid = a[Math.floor(a.length / 2)]
  const local = (p: { x: number; z: number }) => [p.x - d.at.x, p.z - d.at.z]
  const [x, z] = local(mid)
  const span = idx % 2 ? 4.5 : 8
  const ox = x - shape.x > 0 ? -1 : 1 - span,
    oz = z - shape.z > 0 ? -1 : 1 - span
  function select(i: number) {
    pick(i)
    set(d.ramps?.[i] ?? { x: 0, z: 0, limit: 40 })
  }
  function drag(ev: React.PointerEvent<SVGSVGElement>) {
    if (!move.current) return
    const pt = new DOMPoint(ev.clientX, ev.clientY).matrixTransform(
      ev.currentTarget.getScreenCTM()!.inverse(),
    )
    const limit = (v: number) => Math.max(-side, Math.min(side, Math.round(v * 100))) / 100
    set({ ...shape, x: limit(pt.x - (x - shape.x)), z: limit(pt.y - (z - shape.z)) })
  }
  useEffect(() => {
    if (!open) return
    showRamp(plan, idx, !check.error)
    return () => showRamp()
  }, [open, plan, idx, check.error])
  return (
    <>
      <button className="secondary" onClick={() => toggle(!open)}>
        {open ? '收起匝道编辑' : '编辑匝道'}
      </button>
      {open && (
        <div className="engineering">
          <div className="engine-status">
            {idx % 2 ? '环形左转' : '外侧右转'} · {rampNames[idx]}{' '}
            <strong>{check.error ? '无效' : '¥' + check.cost}</strong>
          </div>
          <svg
            className="ramp-map"
            viewBox={[ox, oz, span, span].join(' ')}
            aria-label="匝道控制图"
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId)
              move.current = true
              drag(e)
            }}
            onPointerMove={drag}
            onPointerCancel={() => (move.current = false)}
            onPointerUp={() => (move.current = false)}
          >
            <path d="M-7 0H7 M0 -7V7" stroke="#43596a" strokeWidth=".75" />
            {arms.map(({ points }, i) => (
              <polyline
                key={i}
                points={points.map((p) => local(p).join(',')).join(' ')}
                fill="none"
                stroke={i === idx ? (check.error ? '#ff826d' : '#67f7cc') : '#648091'}
                strokeWidth={i === idx ? 0.29 : 0.16}
              />
            ))}
            <circle
              cx={x}
              cy={z}
              r={idx % 2 ? 0.18 : 0.26}
              fill="#ffd280"
              stroke="#0c2638"
              strokeWidth=".055"
            />
          </svg>
          <div className="ramp-buttons">
            {rampNames.map((v, i) => (
              <button className={i === idx ? 'active' : ''} key={i} onClick={() => select(i)}>
                {v}
              </button>
            ))}
          </div>
          <small>{check.error || '选方向，在图中拖动金色控制点'}</small>
          <Range
            name="东西位移"
            min={-side}
            max={side}
            value={Math.round(shape.x * 100)}
            unit="% 格长"
            change={(x) => set({ ...shape, x: x / 100 })}
          />
          <Range
            name="南北位移"
            min={-side}
            max={side}
            value={Math.round(shape.z * 100)}
            unit="% 格长"
            change={(z) => set({ ...shape, z: z / 100 })}
          />
          <Range
            name="弯道重心"
            min={-100}
            max={100}
            value={shape.bias ?? 0}
            unit="%"
            change={(bias) => set({ ...shape, bias })}
          />
          <h4>匝道限速 · km/h</h4>
          <div className="options">
            {[25, 30, 40, 50].map((n) => (
              <button
                key={n}
                className={n === shape.limit ? 'active' : ''}
                aria-label={'匝道限速 ' + n}
                onClick={() => set({ ...shape, limit: n })}
              >
                {n}
              </button>
            ))}
          </div>
          <button className="secondary" onClick={() => set({ ...shape, closed: !shape.closed })}>
            {shape.closed ? '已封闭 · 点击开放' : '通行中 · 点击封闭'}
          </button>
          <button
            className="primary"
            disabled={
              !!check.error ||
              (dist(old, shape) < 0.001 &&
                old.limit === shape.limit &&
                !!old.closed === !!shape.closed &&
                (old.bias ?? 0) === (shape.bias ?? 0))
            }
            onClick={() => edit(cmd)}
          >
            应用匝道调整
          </button>
          <div className="options">
            <button onClick={() => set(old)}>撤销预览</button>
            <button onClick={() => set({ x: 0, z: 0, limit: 40 })}>恢复原线</button>
          </div>
        </div>
      )}
    </>
  )
}
export function JoinButton({ city, lot }: { city: City; lot: Lot }) {
  const at = { x: lot.x, z: lot.z }
  const q = quote(city, { type: 'join', at })
  return (
    <>
      <button
        className="secondary"
        disabled={!!q.error}
        onClick={() => {
          edit({ type: 'join', at })
          tool('road')
        }}
      >
        增设接点 · ¥120
      </button>
      <small>{q.error || '接点 ' + key(at) + ' · 也可直接从此处拖出支路'}</small>
    </>
  )
}
