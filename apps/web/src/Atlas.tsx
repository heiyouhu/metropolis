import { useEffect, useRef } from 'react'
import { LIMIT, SIDE, terrain, height, shore, type City, type Kind } from '@metro/simulation'
import { center, travel } from './session'

const palette: Partial<Record<Kind, string>> = {
  home: '#eab45d',
  shop: '#84c8dc',
  plant: '#c8926c',
  park: '#a8d17e',
  office: '#e1dbc5',
  monument: '#f0a58f',
  police: '#94afd2',
  fire: '#e79b84',
  hospital: '#f3efe2',
  school: '#e8c27c',
  power: '#b6a27f',
  water: '#91cad7',
  bus: '#e1ae63',
  metro: '#83b8c5',
  rail: '#a6b6b3',
}

export function Atlas({ city }: { city: City }) {
  const ref = useRef<HTMLCanvasElement>(null),
    pin = useRef<HTMLSpanElement>(null),
    coords = useRef<HTMLSpanElement>(null)
  const { lots, seed } = city
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext('2d')!,
      scale = canvas.width / SIDE
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    for (let x = -LIMIT; x <= LIMIT; x++)
      for (let z = -LIMIT; z <= LIMIT; z++) {
        const ground = terrain({ x, z }, seed)
        const grain = (Math.sin(x * 12.9898 + z * 78.233 + seed) * 43758.5453) % 1
        const k = 0.94 + Math.abs(grain) * 0.1
        if (ground === '水域') {
          const depth = Math.max(0, Math.min(1, -shore(x, z, seed) / 7))
          ctx.fillStyle = 'hsl(' + (188 - depth * 8) + ' ' + (38 - depth * 12) + '% ' + (48 - depth * 20) * k + '%)'
        } else if (ground === '山地') {
          const h = height(x, z, seed)
          ctx.fillStyle = 'hsl(' + (58 - Math.min(14, h)) + ' ' + (14 + Math.min(10, h)) + '% ' + (46 + Math.min(15, h * 1.6)) * k + '%)'
        } else {
          ctx.fillStyle = 'hsl(96 19% ' + (45 * k) + '%)'
        }
        ctx.fillRect((x + LIMIT) * scale, (z + LIMIT) * scale, scale + 0.35, scale + 0.35)
      }
    for (const l of Object.values(lots)) {
      const odd = l.part ? 0.6 : 1
      ctx.globalAlpha = odd
      ctx.fillStyle = l.kind === 'road' ? '#f4e8c8' : palette[l.kind] ?? '#eadfca'
      ctx.fillRect((l.x + LIMIT) * scale, (l.z + LIMIT) * scale, scale + (l.kind === 'road' ? 0.45 : 0.15), scale + (l.kind === 'road' ? 0.45 : 0.15))
    }
    ctx.globalAlpha = 1
    function update() {
      const p = center()
      if (!pin.current) return
      pin.current.style.left = ((p.x + LIMIT + 0.5) / SIDE) * 100 + '%'
      pin.current.style.top = ((p.z + LIMIT + 0.5) / SIDE) * 100 + '%'
      if (coords.current) coords.current.textContent = 'X ' + Math.round(p.x) + ' · Z ' + Math.round(p.z)
    }
    update()
    const timer = window.setInterval(update, 150)
    return () => window.clearInterval(timer)
  }, [lots, seed])
  return (
    <>
      <div className="atlas-caption">
        <span>193 × 193 · 点击地图跳转视角</span>
        <span ref={coords} className="atlas-coords">X 0 · Z 0</span>
      </div>
      <div className="atlas">
        <canvas
          aria-label="区域导航"
          ref={ref}
          width={SIDE * 2}
          height={SIDE * 2}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            travel({
              x: Math.floor(((e.clientX - r.left) * SIDE) / r.width) - LIMIT,
              z: Math.floor(((e.clientY - r.top) * SIDE) / r.height) - LIMIT,
            })
          }}
        />
        <span ref={pin} className="atlas-pin" />
        <i className="atlas-north" aria-hidden="true">N</i>
        <span className="atlas-hint" aria-hidden="true">点击跳转</span>
      </div>
      <div className="atlas-legend" aria-hidden="true">
        <span><i className="lg-water" />水域</span>
        <span><i className="lg-land" />平原</span>
        <span><i className="lg-mount" />山地</span>
        <span><i className="lg-road" />道路</span>
        <span><i className="lg-home" />建筑</span>
      </div>
      <div className="options three atlas-jump" role="group" aria-label="快速跳转">
        {[-64, 0, 65].map((x, i) => (
          <button key={x} onClick={() => travel({ x, z: x ? -6 : 0 })}>
            {['西原', '中心', '东岸'][i]}
          </button>
        ))}
      </div>
      <p className="panel-note">绿色为可建设平原，灰褐色为山地，蓝色为水域。白色细线表示已建道路。</p>
    </>
  )
}
