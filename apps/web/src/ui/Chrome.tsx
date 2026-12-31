import { Fragment } from 'react'
import {
  BarChart3,
  Bird,
  ChevronDown,
  CircleHelp,
  CloudRain,
  Coins,
  Layers3,
  LocateFixed,
  Map as MapIcon,
  Menu,
  Minus,
  Moon,
  Navigation,
  Pause,
  Play,
  Plus,
  Save,
  Smile,
  Sun,
  UsersRound,
  X,
} from 'lucide-react'
import { catalogue, day, modes, type Kind } from '@metro/simulation'
import {
  camera,
  configure,
  designs,
  manual,
  panel,
  toast,
  toggleAdvisor,
  tool,
  useGame,
  type Tool,
} from '../session'
import { guideState } from './guide'
import { cx, fmt, IconBtn, names, signed, stageOf, tint, toolIcons } from './shared'

const dateLabel = (tick: number) => {
  const date = new Date(Date.UTC(2035, 2, 1 + Math.floor(tick / 24)))
  return date.toISOString().slice(0, 10).replaceAll('-', '.')
}

export function TopBar() {
  const { city: c, stats: s, panel: p, weather, lighting, advisor, selected } = useGame()
  if (!c || !s) return null
  const wet = weather === 'rain' || (weather === 'auto' && Math.floor((c.tick + 104) / 72) % 4 === 2)
  const dark =
    lighting === 'night' ||
    (lighting === 'auto' && (c.tick + 104) % 240 >= 180) ||
    (lighting === 'auto' && (c.tick + 104) % 240 < 60)
  const stage = stageOf(c.pop)
  const guide = guideState(c, s)
  const advisorVisible = advisor && !p && !selected
  const showDot = !advisorVisible && !guide.allDone
  return (
    <header className="topbar">
      <button
        className="brand surface"
        onClick={() => panel('city')}
        aria-label="城市菜单"
        title="城市菜单"
      >
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 40 40" fill="none">
            <circle cx="30.5" cy="10.5" r="4.2" fill="currentColor" opacity=".55" />
            <path
              d="M8.5 29.5V20l5.8-3.8v13.3M16 29.5V12.7l7.2-4.8v21.6M24.8 29.5V17l6.8 4.2v8.3Z"
              fill="currentColor"
            />
            <path d="M6 31.8h28" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </span>
        <span className="brand-copy">
          <strong>{c.name}</strong>
          <small>
            {stage.name} · 第 {day(c) + 1} 天
          </small>
        </span>
        <ChevronDown className="brand-chevron" size={15} aria-hidden="true" />
      </button>

      <button className="metrics surface" onClick={() => panel('charts')} aria-label="城市统计">
        <span className="metric" style={tint('#f4c667')}>
          <span className="metric-icon" aria-hidden="true">
            <Coins size={19} strokeWidth={2} />
          </span>
          <span className="metric-copy">
            <strong>¥{fmt(c.cash)}</strong>
            <small className={cx('metric-sub', s.net < 0 && 'negative')}>
              {signed(s.net)} / 日
            </small>
          </span>
        </span>
        <span className="metric" style={tint('#8fcbe0')}>
          <span className="metric-icon" aria-hidden="true">
            <UsersRound size={19} strokeWidth={2} />
          </span>
          <span className="metric-copy">
            <strong>{fmt(c.pop)}</strong>
            <small className="metric-sub">居民</small>
          </span>
        </span>
        <span className="metric" style={tint('#9bd6ac')}>
          <span className="metric-icon" aria-hidden="true">
            <Smile size={19} strokeWidth={2} />
          </span>
          <span className="metric-copy">
            <strong>{s.happiness}%</strong>
            <small className="metric-sub">幸福度</small>
          </span>
        </span>
      </button>

      <div className="system surface">
        <button
          className={cx('advisor-toggle', advisorVisible && 'on')}
          onClick={toggleAdvisor}
          aria-label="城市顾问"
          aria-pressed={advisorVisible}
          title="城市顾问"
        >
          <Bird size={18} strokeWidth={1.9} />
          <span>顾问</span>
          {showDot && <i className="notice-dot" aria-hidden="true" />}
        </button>
        <button
          className="climate"
          title="时间与天气"
          aria-label="时间与天气"
          onClick={() => panel('layers')}
        >
          {wet ? <CloudRain size={18} /> : dark ? <Moon size={18} /> : <Sun size={18} />}
          <b>{wet ? 18 : dark ? 17 : 24}°</b>
        </button>
        <span className="system-divider" aria-hidden="true" />
        <IconBtn name="保存城市" icon={Save} click={manual} />
        <IconBtn
          name="主菜单"
          icon={Menu}
          click={() => panel('city')}
          active={p === 'city'}
        />
      </div>
    </header>
  )
}

const toolColors: [Tool, string][] = [
  ['inspect', '#f1eadb'],
  ['road', '#f3c360'],
  ['home', '#8fd4a4'],
  ['shop', '#80c8df'],
  ['plant', '#d4aa72'],
  ['park', '#a1c77c'],
  ['hospital', '#e8a18f'],
  ['bus', '#b3b8e8'],
  ['remove', '#e59b86'],
]

export function ToolDock() {
  const {
    city: c,
    stats,
    tool: t,
    mode,
    panel: p,
    advisor,
    selected,
  } = useGame()
  if (!c) return null
  const menu = (v: Tool) =>
    v === 'hospital' ? 'services' : v === 'bus' ? 'transit' : v === 'road' ? 'streets' : null
  const guide =
    stats && advisor && !p && !selected && t === 'inspect'
      ? guideState(c, stats).current
      : undefined
  const guideKey = guide?.key

  return (
    <nav className="dock surface" aria-label="建造工具">
      {toolColors.map(([v, color], i) => {
        let current: Tool = v
        if (
          v === 'hospital' &&
          ['office', 'monument', 'police', 'fire', 'school', 'water', 'power'].includes(t)
        )
          current = t
        if (v === 'bus' && ['metro', 'rail'].includes(t)) current = t
        const active = current === t || (!!menu(v) && p === menu(v)),
          Icon = toolIcons[current]
        const label = v === 'hospital' ? '市政' : v === 'bus' ? '交通' : names[v]
        const guiding =
          !!guideKey &&
          ((guideKey === 'road' && v === 'road') ||
            (guideKey === 'home' && v === 'home') ||
            (guideKey === 'jobs' && v === 'shop'))
        const separatorBefore = i === 1 || i === 2 || i === 6 || i === 8
        return (
          <Fragment key={v}>
            {separatorBefore && <span className="dock-sep" aria-hidden="true" />}
            <button
              title={label}
              aria-label={label}
              className={cx('tool-btn', active && 'chosen', guiding && 'guiding')}
              style={tint(color)}
              onClick={() => {
                if (v === 'road' && t !== 'road') {
                  tool('road', mode)
                  return
                }
                if (menu(v)) panel(menu(v))
                else tool(v)
              }}
            >
              <span className="tool-glyph" aria-hidden="true">
                <Icon size={23} strokeWidth={1.85} />
              </span>
              <span className="tool-label">{label}</span>
            </button>
          </Fragment>
        )
      })}
    </nav>
  )
}

export function TimeDock() {
  const { city: c, stats, speed, panel: p, advisor, selected, tool: t } = useGame()
  if (!c || !stats) return null
  const guide =
    advisor && !p && !selected && t === 'inspect' ? guideState(c, stats).current : undefined
  const guiding = guide?.key === 'grow' && speed !== 4
  return (
    <section className="time surface" aria-label="时间与速度">
      <div className="time-head">
        <div className="time-date">
          <strong>{dateLabel(c.tick)}</strong>
          <small>第 {day(c) + 1} 天 · {speed ? speed + '×' : '已暂停'}</small>
        </div>
        <span className="time-pulse" aria-hidden="true">
          {speed ? <Play size={12} fill="currentColor" /> : <Pause size={12} fill="currentColor" />}
        </span>
      </div>
      <div className="track" aria-hidden="true">
        <i style={{ width: (((c.tick % 24) + 1) / 24) * 100 + '%' }} />
      </div>
      <div className="speeds">
        {[0, 1, 2, 4].map((v) => {
          const pause = v === 0
          const active = speed === v
          const target = guide?.key === 'grow' && v === 4
          return (
            <button
              key={v}
              className={cx('speed-btn', active && 'active', target && guiding && 'guiding')}
              aria-label={pause ? '暂停' : v + '倍速'}
              title={pause ? '暂停' : v + '倍速'}
              aria-pressed={active}
              onClick={() => configure({ speed: v })}
            >
              {pause ? <Pause size={14} fill="currentColor" /> : v + '×'}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function ViewRail() {
  const { panel: p, layer } = useGame()
  return (
    <nav className="view-rail surface" aria-label="城市视图">
      <button
        aria-label="区域地图"
        title="区域地图"
        className={cx(p === 'atlas' && 'active')}
        onClick={() => panel('atlas')}
      >
        <MapIcon size={19} strokeWidth={1.8} />
        <span>区域地图</span>
      </button>
      <button
        aria-label="数据图层"
        title="数据图层"
        className={cx((p === 'layers' || layer !== 'normal') && 'active')}
        onClick={() => panel('layers')}
      >
        <Layers3 size={19} strokeWidth={1.8} />
        <span>数据图层</span>
      </button>
      <button
        aria-label="财政与人口"
        title="财政与人口"
        className={cx(p === 'charts' && 'active')}
        onClick={() => panel('charts')}
      >
        <BarChart3 size={19} strokeWidth={1.8} />
        <span>财政与人口</span>
      </button>
    </nav>
  )
}

export function Corner() {
  return (
    <div className="corner">
      <IconBtn
        name="快捷键与帮助"
        icon={CircleHelp}
        click={() => panel('help')}
        className="help-btn"
      />
      <div className="zoom surface">
        <IconBtn name="回到市中心" icon={LocateFixed} click={() => camera('reset')} />
        <IconBtn name="放大" icon={Plus} click={() => camera('in')} />
        <IconBtn name="缩小" icon={Minus} click={() => camera('out')} />
      </div>
      <button
        className="compass surface"
        onClick={() => camera('north')}
        title="指北"
        aria-label="指北"
      >
        <div id="compass">
          <b>N</b>
          <Navigation size={17} fill="currentColor" />
        </div>
      </button>
    </div>
  )
}

export function ToolCue() {
  const {
    city: c,
    tool: t,
    panel: p,
    mode,
    upgrade,
    avoid,
    shape,
    span,
    endpoint,
    anchor,
    navigation,
    hint,
  } = useGame()
  if (!c || p) return null

  if (navigation)
    return (
      <div className="cue surface" role="status">
        <span className="cue-badge">导航</span>
        <b>车道导航</b>
        <span className="cue-hint">{hint || '点击任意普通道路或接口作为终点'}</span>
        <IconBtn name="结束导航" icon={X} click={() => tool('inspect')} />
      </div>
    )

  if (t === 'inspect') return null
  const label = shape
    ? shape === 'span'
      ? (span.single ? '匝道' : '主线') + ' ' + span.from + ' → ' + span.to + ' 层'
      : designs[shape]
    : t === 'road'
      ? (upgrade ? '改建 · ' : avoid ? '绕行 · ' : '') + modes[mode]
      : names[t]
  const message =
    t === 'road'
      ? shape === 'clover'
        ? '选择中心 · 四侧各 7 格'
        : endpoint
          ? '移动控制点 · 点击确认'
          : anchor
            ? '选择终点'
            : shape
              ? '选择起点'
              : '拖动铺路，或点选起点与终点'
      : t === 'remove'
        ? '点击地块拆除'
        : t === 'move'
          ? '选择新址'
          : '点击地块建造'
  const price =
    hint || (shape ? '' : t in catalogue ? '¥' + fmt(catalogue[t as Kind].cost) : '')

  return (
    <div className="cue surface" role="status">
      <button
        className="cue-tool"
        onClick={() =>
          t === 'road' ? panel('streets') : toast('点击空地放置，按 Esc 退出工具')
        }
      >
        {label}
        {t === 'road' && <ChevronDown size={14} aria-hidden="true" />}
      </button>
      <span className="cue-hint">{message}</span>
      {price && <b className="cue-price">{price}</b>}
      <IconBtn name="退出建造" icon={X} click={() => tool('inspect')} />
    </div>
  )
}

export function Loading({ failure }: { failure?: string }) {
  return (
    <div className="loading" role="status" aria-live="polite">
      <span className="loading-mark" aria-hidden="true">
        <svg viewBox="0 0 40 40" fill="none">
          <path
            d="M8.5 29.5V20l5.8-3.8v13.3M16 29.5V12.7l7.2-4.8v21.6M24.8 29.5V17l6.8 4.2v8.3Z"
            fill="currentColor"
          />
          <path d="M6 31.8h28" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      </span>
      <span className="eyebrow">METROPOLIS</span>
      <strong>{failure ? '城市没能加载' : '正在展开这片土地'}</strong>
      <p>{failure || '整理地形、道路与第一缕晨光…'}</p>
      {failure ? (
        <button className="action primary" onClick={() => location.reload()}>
          重新加载
        </button>
      ) : (
        <span className="loading-bar" aria-hidden="true">
          <i />
        </span>
      )}
    </div>
  )
}
