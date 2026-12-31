import { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { Layers3, X } from 'lucide-react'
import { boot, configure, panel, useGame } from './session'
import './hud.css'
import { Advisor } from './ui/Advisor'
import { Loading, Corner, TimeDock, ToolCue, ToolDock, TopBar, ViewRail } from './ui/Chrome'
import { HelpDialog, LibraryDialog, NewCityDialog } from './ui/Dialogs'
import { Panels } from './ui/Panels'

const layerLabels: Record<string, string> = {
  population: '居住密度',
  income: '税收潜力',
  traffic: '交通',
  value: '地价',
  pollution: '污染',
  noise: '噪声',
  transit: '公交线网',
}

function App() {
  const ref = useRef<HTMLCanvasElement>(null)
  const {
    city,
    tool: t,
    panel: p,
    layer,
    failure,
    storage,
    message,
    advisor,
    selected,
  } = useGame()
  useEffect(() => {
    if (ref.current) boot(ref.current)
  }, [])
  const modal = p === 'new' || p === 'files' || p === 'help'
  const advisorVisible = advisor && !p && !selected

  return (
    <main className={t === 'inspect' ? '' : 'is-editing'}>
      <canvas ref={ref} className={t === 'inspect' ? '' : 'editing'} aria-label="三维城市地图" />
      <div className="scene-scrim" aria-hidden="true" />
      <TopBar />
      {advisorVisible && <Advisor />}
      <Panels />
      <ViewRail />
      <TimeDock />
      <ToolDock />
      <Corner />
      <ToolCue />
      {layer !== 'normal' && !p && (
        <button
          className="badge surface"
          aria-label="关闭图层"
          title="关闭图层"
          onClick={() => configure({ layer: 'normal' })}
        >
          <Layers3 size={15} aria-hidden="true" />
          <span>关闭图层</span>
          <i>{layerLabels[layer] ?? ''}</i>
          <X size={13} aria-hidden="true" />
        </button>
      )}
      {modal && <div className="shade" onClick={() => panel(null)} />}
      {p === 'new' && <NewCityDialog />}
      {p === 'files' && <LibraryDialog />}
      {p === 'help' && <HelpDialog />}
      {(storage || message) && (
        <div className="toast surface" role="status">
          <span className="toast-dot" aria-hidden="true" />
          {storage || message}
        </div>
      )}
      {(!city || failure) && <Loading failure={failure} />}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
