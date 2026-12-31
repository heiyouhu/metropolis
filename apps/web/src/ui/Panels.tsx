import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Building2,
  ChartNoAxesCombined,
  ChevronRight,
  CircleHelp,
  Coins,
  Compass,
  Construction,
  Factory,
  FolderOpen,
  Gauge,
  Layers3,
  Map as MapIcon,
  MapPlus,
  Move,
  MoveUpRight,
  Route,
  Save,
  Sparkles,
  Tag,
  Trash2,
  Trees,
  UsersRound,
  Volume2,
} from 'lucide-react'
import {
  business,
  catalogue,
  describe,
  district,
  junction,
  key,
  linked,
  modes,
  speedLimit,
  type Kind,
  type Mode,
} from '@metro/simulation'
import { Atlas } from '../Atlas'
import { JoinButton, Ramps, SignalPanel } from '../RoadControls'
import {
  beginNavigation,
  configure,
  edit,
  engineer,
  locateResident,
  manual,
  panel,
  tool,
  useGame,
  watchResident,
  type Tool,
} from '../session'
import { Card, cx, fmt, names, rows, signed, stageOf, tint, toolIcons } from './shared'

const layerMeta = [
  { value: 'normal', label: '自然', icon: MapIcon, hint: '收起数据图层，查看城市原本的样子。' },
  { value: 'population', label: '居住密度', icon: UsersRound, hint: '颜色越深，居住人口越集中。' },
  { value: 'income', label: '税收潜力', icon: Coins, hint: '显示街区与企业的税收贡献潜力。' },
  { value: 'traffic', label: '交通', icon: Route, hint: '颜色越暖，道路排队与拥堵越明显。' },
  { value: 'value', label: '地价', icon: Tag, hint: '公园与良好环境抬高地价，污染会压低它。' },
  { value: 'pollution', label: '污染', icon: Factory, hint: '工业与发电设施会带来污染。' },
  { value: 'noise', label: '噪声', icon: Volume2, hint: '繁忙道路与工业区会产生噪声。' },
  { value: 'transit', label: '公交线网', icon: Compass, hint: '查看公交、地铁与铁路的连线。' },
] as const

type LayerValue = (typeof layerMeta)[number]['value']

function MenuPanel() {
  const { city: c, panel: p } = useGame()
  if (!c) return null
  const stage = stageOf(c.pop)
  const entries: [typeof MapPlus, string, () => void][] = [
    [MapPlus, '新建城市', () => panel('new')],
    [Save, '保存城市', manual],
    [FolderOpen, '载入城市', () => panel('files')],
    [ChartNoAxesCombined, '城市统计', () => panel('charts')],
    [CircleHelp, '操作指南', () => panel('help')],
  ]
  return (
    <Card title="城市大厅" eyebrow="CITY HALL" place="menu" close={() => panel(null)}>
      <div className="menu-card">
        <div className="menu-city-mark" aria-hidden="true">
          <Building2 size={22} />
        </div>
        <div>
          <strong>{c.name}</strong>
          <small>
            {stage.name} · 第 {Math.floor(c.tick / 24) + 1} 天
          </small>
        </div>
        <span className="menu-pop">
          <b>{fmt(c.pop)}</b> 人
        </span>
      </div>
      <div className="entry-list">
        {entries.map(([Icon, label, click]) => (
          <button className="entry" key={label} onClick={click}>
            <span className="entry-icon" aria-hidden="true">
              <Icon size={18} strokeWidth={1.9} />
            </span>
            <span className="entry-copy">{label}</span>
            <ChevronRight size={16} aria-hidden="true" />
          </button>
        ))}
      </div>
      <button className="action ghost wide menu-resume" onClick={() => panel(null)}>
        <ArrowLeft size={15} aria-hidden="true" />
        继续建造
      </button>
      <div className="menu-foot">
        <span className="save-dot" aria-hidden="true" />
        <span>本机自动保存 · 每 5 秒及建设后</span>
        {p === 'city' && <span className="menu-foot-tag">实时</span>}
      </div>
    </Card>
  )
}

function Residents() {
  const t = useGame((s) => s.traffic)
  const [id, set] = useState('')
  useEffect(
    () => () => {
      watchResident(0)
    },
    [],
  )
  if (!t) return null
  const r = t.residents,
    w = t.watched
  const phases = ['在家', '步行出发', '已抵达', '步行回家', '驾车出发', '驾车回家', '已停车']
  return (
    <Card title="居民出行" eyebrow="RESIDENT JOURNEYS" place="left">
      <div className="travel-split">
        <div style={tint('#8fd4a4')}>
          <small>步行中</small>
          <b>{fmt(r.walking)}</b>
        </div>
        <div style={tint('#80c8df')}>
          <small>驾车中</small>
          <b>{fmt(r.driving)}</b>
        </div>
        <div style={tint('#f3c360')}>
          <small>在目的地</small>
          <b>{fmt(r.away)}</b>
        </div>
      </div>
      {rows({
        '已安置 / 人口': fmt(r.housed) + ' / ' + fmt(r.total),
        缺少附近目的地: fmt(r.isolated),
        居民完成行程: fmt(r.completed),
        车辆动态改道: fmt(t.rerouted) + ' 次',
      })}
      <h4>查询居民 · 1 – {fmt(r.housed)}</h4>
      <form
        className="lookup"
        onSubmit={(e) => {
          e.preventDefault()
          watchResident(Number(id))
        }}
      >
        <input
          aria-label="居民编号"
          type="number"
          placeholder="输入编号"
          value={id}
          min="1"
          max={r.housed}
          required
          onChange={(e) => set(e.target.value)}
        />
        <button className="action primary compact">查询</button>
      </form>
      {w && (
        <div className="trip-info">
          <h4>
            #{w.id}　{phases[w.state]}
          </h4>
          {rows({
            住宅: w.home,
            目的地: (w.kind ? names[w.kind] + '　' : '') + w.destination,
            当前坐标: w.at.x.toFixed(1) + ' , ' + w.at.z.toFixed(1),
          })}
          <button className="action ghost compact" onClick={locateResident}>
            定位当前行程
          </button>
        </div>
      )}
      <h4>实时抽查</h4>
      {r.samples.map((s) => (
        <button
          className="trip-row"
          key={s.id}
          onClick={() => {
            set(String(s.id))
            watchResident(s.id)
          }}
        >
          <strong>#{s.id}</strong>
          <span>{s.kind ? names[s.kind] : '暂无去处'}</span>
          <b>{phases[s.state]}</b>
        </button>
      ))}
      <p className="panel-note">点击一位居民查看实时状态。步行按街道距离计时，驾车行程参与排队与改道。</p>
    </Card>
  )
}

function StatsPanel() {
  const { city: c, stats: s, traffic, jam, lines, cars } = useGame()
  if (!c || !s) return null
  const maxBar = Math.max(1, ...(c.history ?? []).map((r) => Math.abs(r.income - r.upkeep)))
  return (
    <Card title="城市概览" eyebrow="CITY DASHBOARD" place="right">
      <div className="balance">
        <div className="balance-main">
          <span className="eyebrow">每日结余</span>
          <strong className={s.net < 0 ? 'negative' : 'positive'}>
            {signed(s.net)}
            <small> / 日</small>
          </strong>
          <div className="balance-bars" aria-hidden="true">
            <span className="income" style={{ width: Math.min(100, (s.income / Math.max(1, s.income + s.upkeep)) * 100) + '%' }} />
            <span className="upkeep" style={{ width: Math.min(100, (s.upkeep / Math.max(1, s.income + s.upkeep)) * 100) + '%' }} />
          </div>
          <div className="balance-legend">
            <span><i className="dot income" />收入 <b>¥{fmt(s.income)}</b></span>
            <span><i className="dot upkeep" />维护 <b>−¥{fmt(s.upkeep)}</b></span>
          </div>
        </div>
        {c.history.length > 0 && (
          <div className="history">
            <small>近 {c.history.length} 日结余</small>
            <div>
              {c.history.map((d) => (
                <i
                  key={d.day}
                  className={d.income >= d.upkeep ? 'up' : 'down'}
                  title={'第 ' + d.day + ' 天 · ' + fmt(d.pop) + ' 人 · ¥' + fmt(d.cash)}
                  style={{ height: Math.max(3, (Math.abs(d.income - d.upkeep) / maxBar) * 36) }}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="tax-control">
        <div className="tax-head">
          <label htmlFor="tax-rate">税率 {c.tax}%</label>
          <small>建议保持 8–12%</small>
        </div>
        <input
          id="tax-rate"
          aria-label="税率"
          type="range"
          min="5"
          max="20"
          value={c.tax}
          onChange={(e) => edit({ type: 'tax', rate: +e.target.value })}
        />
        <div className="tax-scale" aria-hidden="true">
          <span>5%</span><span>12%</span><span>20%</span>
        </div>
      </div>

      <div className="overview-actions">
        <button className="action primary" onClick={() => panel('residents')}>
          <UsersRound size={16} aria-hidden="true" />
          居民出行
        </button>
        <button className="action ghost" onClick={() => panel('layers')}>
          <Layers3 size={16} aria-hidden="true" />
          查看数据图层
        </button>
      </div>

      <div className="stat-section">
        <span className="eyebrow">人口与就业</span>
        {rows({
          家庭户数: fmt(s.families),
          '人口 / 容量': fmt(c.pop) + ' / ' + fmt(s.capacity),
          '就业 / 岗位': fmt(s.employed) + ' / ' + fmt(s.jobs),
          工资总额: '¥' + fmt(s.salary),
          企业净利润: '¥' + fmt(s.profit),
          企业税收: '¥' + fmt(s.companyTax),
          亏损企业: s.unprofitable + ' 家',
        })}
      </div>

      <div className="stat-section">
        <span className="eyebrow">市政与保障</span>
        {rows({
          每日税收: '¥' + fmt(s.income),
          每日维护: '−¥' + fmt(s.upkeep),
          净收入: signed(s.net) + ' / 日',
          市政覆盖: s.coverage + '%',
          水电保障: Math.round(s.utilities * 100) + '%',
          脱离道路: s.offline + ' 栋',
          '车辆 / 公交线路': cars + ' / ' + lines,
          排队车辆占比: jam + '%',
          拥堵幸福度损失: '−' + Math.round(Math.max(0, (c.congestion ?? 0) - 15) * 0.21),
        })}
      </div>

      <div className="stat-section">
        <span className="eyebrow">交通运行</span>
        {rows({
          路网平均时速: (traffic?.meanSpeed ?? 0) + ' km/h',
          '等候 / 货运': (traffic?.queued ?? 0) + ' / ' + (traffic?.freight ?? 0),
          累计完成行程: fmt(traffic?.completed ?? 0),
          动态改道: (traffic?.rerouted ?? 0) + ' 次',
          '步行 / 驾车':
            fmt(traffic?.residents.walking ?? 0) + ' / ' + fmt(traffic?.residents.driving ?? 0),
          '内侧车道 / 匝道': (traffic?.inner ?? 0) + ' / ' + (traffic?.onRamp ?? 0) + ' 辆',
          '累计换道 / 并行通过': (traffic?.changes ?? 0) + ' / ' + (traffic?.parallel ?? 0),
          未连通行程: traffic?.blocked ?? 0,
        })}
      </div>
    </Card>
  )
}

function LayersPanel() {
  const { layer, lighting, weather } = useGame()
  const active = layerMeta.find((l) => l.value === layer) ?? layerMeta[0]
  return (
    <Card title="视图与图层" eyebrow="INFO VIEWS" place="right">
      <h4>数据图层</h4>
      <div className="options layer-grid" role="group" aria-label="数据图层">
        {layerMeta.map(({ value, label, icon: Icon }) => (
          <button
            key={value}
            className={layer === value ? 'active' : ''}
            aria-pressed={layer === value}
            onClick={() => configure({ layer: value as LayerValue })}
          >
            <Icon size={17} strokeWidth={1.9} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <p className="layer-desc">{active.hint}</p>
      {layer === 'transit' ? (
        <p className="legend">
          <span>● 公交</span>
          <span>● 地铁</span>
          <span>● 火车</span>
        </p>
      ) : (
        layer !== 'normal' && (
          <div className="scale">
            低<i />高
          </div>
        )
      )}

      <div className="panel-divider" />
      <h4>光照</h4>
      <div className="options four" role="group" aria-label="光照">
        {(
          [
            ['day', '白天'],
            ['dusk', '黄昏'],
            ['night', '夜晚'],
            ['auto', '昼夜循环'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={lighting === value ? 'active' : ''}
            aria-pressed={lighting === value}
            onClick={() => configure({ lighting: value })}
          >
            {label}
          </button>
        ))}
      </div>
      <h4>天气</h4>
      <div className="options three" role="group" aria-label="天气">
        {(
          [
            ['sun', '晴天'],
            ['rain', '下雨'],
            ['auto', '自动'],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className={weather === value ? 'active' : ''}
            aria-pressed={weather === value}
            onClick={() => configure({ weather: value })}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="panel-note">切换图层不会改变城市，只改变你观察它的方式。</p>
    </Card>
  )
}

const roadModeIcons: Record<Mode, typeof Route> = {
  normal: Route,
  boulevard: Trees,
  oneway: MoveUpRight,
  highway: Gauge,
  flyover: Construction,
  tunnel: MoveUpRight,
}

function RoadsPanel() {
  const { span, mode, upgrade } = useGame()
  return (
    <Card title="道路与工程" eyebrow="ROADS & INTERCHANGES" place="right">
      <h4>常规道路</h4>
      <div className="options road-types" role="group" aria-label="道路类型">
        {(Object.keys(modes) as Mode[]).map((v) => {
          const Icon = roadModeIcons[v]
          return (
            <button
              key={v}
              className={mode === v && !upgrade ? 'active' : ''}
              aria-pressed={mode === v && !upgrade}
              onClick={() => tool('road', v)}
            >
              <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
              <span>{modes[v]}</span>
            </button>
          )
        })}
      </div>
      <button className="action ghost wide auto-detour" onClick={() => tool('road', mode, false, true)}>
        <Sparkles size={15} aria-hidden="true" />
        自动绕行 · {modes[mode]}
      </button>
      <p className="panel-note">单行道沿绘制方向通行。水面会自动建桥，穿山时自动成为隧道。拖动道路，或依次点击起点和终点。</p>

      <div className="panel-divider" />
      <h4>沿现有道路改建 · ¥75 / 格</h4>
      <div className="options three" role="group" aria-label="改建道路">
        {(Object.keys(modes) as Mode[]).map((v) => (
          <button
            key={v}
            className={upgrade && mode === v ? 'active' : ''}
            aria-pressed={upgrade && mode === v}
            onClick={() => tool('road', v, true)}
          >
            改为{modes[v]}
          </button>
        ))}
      </div>

      <div className="panel-divider" />
      <h4>自由线形</h4>
      <div className="engineering-picks">
        <button aria-label="自由曲线" onClick={() => engineer('curve')}>
          <span className="pick-icon" aria-hidden="true"><Route size={19} /></span>
          <span><b>自由曲线</b><small>点起点、终点，再拖动弯道</small></span>
        </button>
        <button aria-label="曲线高架" onClick={() => engineer('viaduct')}>
          <span className="pick-icon" aria-hidden="true"><Construction size={19} /></span>
          <span><b>曲线高架</b><small>跨越水面与已有道路</small></span>
        </button>
        <button aria-label="苜蓿叶立交 · 八匝道" className="wide-pick" onClick={() => engineer('clover')}>
          <span className="pick-icon" aria-hidden="true"><Compass size={19} /></span>
          <span><b>苜蓿叶立交 · 八匝道</b><small>点击中心放置，四侧各延伸 7 格</small></span>
        </button>
      </div>

      <div className="panel-divider" />
      <h4>自由立交 · 起点 → 终点</h4>
      <div className="span-setup">
        {(['from', 'to'] as const).map((side) => (
          <div className="span-line" key={side}>
            <span className="span-label">{side === 'from' ? '起点高度' : '终点高度'}</span>
            <div className="options three compact-options">
              {['地面', '一层', '二层'].map((v, i) => (
                <button
                  key={v}
                  className={span[side] === i ? 'active' : ''}
                  aria-pressed={span[side] === i}
                  onClick={() => useGame.setState({ span: { ...span, [side]: i } })}
                >
                  {side === 'from' ? '起' : '终'} · {v}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="options two" role="group" aria-label="立交方向">
        <button
          className={!span.single ? 'active' : ''}
          aria-pressed={!span.single}
          onClick={() => useGame.setState({ span: { ...span, single: false } })}
        >
          双向主线
        </button>
        <button
          className={span.single ? 'active' : ''}
          aria-pressed={span.single}
          onClick={() => useGame.setState({ span: { ...span, single: true } })}
        >
          单向匝道
        </button>
      </div>
      <button
        className="action primary wide"
        disabled={!span.from && !span.to}
        onClick={() => engineer('span')}
      >
        <Construction size={16} aria-hidden="true" />
        绘制自由立交
      </button>
      <p className="panel-note">
        依次点两端与控制点。每升降一层至少 4 格，同层至少 3 格。共用同层端点即可分岔；点击选择工具后可修改层高与方向。
      </p>
    </Card>
  )
}

function BuildGroup({ title, kinds }: { title: string; kinds: Kind[] }) {
  const { city: c } = useGame()
  if (!c) return null
  return (
    <div className="build-group">
      <span className="eyebrow">{title}</span>
      <div className="buildList">
        {kinds.map((v) => {
          const Icon = toolIcons[v as Tool]
          return (
            <button key={v} onClick={() => tool(v)}>
              <span className="build-icon" aria-hidden="true">
                <Icon size={19} strokeWidth={1.85} />
              </span>
              <span className="build-copy">
                <b>{names[v]}</b>
                <small>¥{fmt(catalogue[v].cost)}</small>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function ServicesPanel() {
  return (
    <Card title="市政与发展" eyebrow="CIVIC SERVICES" place="right">
      <BuildGroup title="安全与应急" kinds={['police', 'fire', 'hospital']} />
      <BuildGroup title="教育与能源" kinds={['school', 'power', 'water']} />
      <BuildGroup title="商务与地标" kinds={['office', 'monument']} />
      <p className="panel-note">市政服务提高幸福度；水电设施各扩容 8,000 人。所有建筑都需要接入道路。</p>
    </Card>
  )
}

function TransitPanel() {
  return (
    <Card title="公共交通" eyebrow="PUBLIC TRANSIT" place="right">
      <BuildGroup title="地面公交" kinds={['bus']} />
      <BuildGroup title="轨道交通" kinds={['metro', 'rail']} />
      <p className="panel-note">沿路放置至少两座同类车站，系统会按建设顺序自动连线。公交依赖可达道路。</p>
    </Card>
  )
}

function Inspector() {
  const { city: c, stats: s, tool: t, selected, traffic } = useGame()
  if (!c || !s || !selected || t !== 'inspect') return null
  const l = c.lots[key(selected)]
  if (!l) return null
  const project = l.part ? c.projects?.[l.part] : undefined
  const d = district(c, l),
    a = describe(c, l, s)
  const title = project
    ? project.design.type === 'clover'
      ? '苜蓿叶立交'
      : project.design.span
        ? (project.design.span.single ? '单向匝道' : '立交主线') +
          ' · ' +
          project.design.span.from +
          ' → ' +
          project.design.span.to +
          ' 层'
        : project.design.elevated
          ? '曲线高架'
          : '自由曲线'
    : l.deck
      ? '高架接口 · ' + l.deck + ' 层'
      : l.kind === 'road'
        ? modes[l.mode ?? 'normal']
        : names[l.kind] + ' · Lv.' + l.level
  const status = project
    ? '整段管理'
    : linked(c.lots, l) || l.kind === 'park'
      ? '运行正常'
      : '未接入道路'
  return (
    <Card title={title} eyebrow="SELECTION · 当前选中" place="left" close={() => tool('inspect')}>
      <div className="selection-meta">
        <span className={cx('status-pill', status === '未接入道路' && 'warn')}>{status}</span>
        <span>地块 {l.x} , {l.z}</span>
      </div>
      {rows({
        地价指数: d.value,
        污染: d.pollution + '%',
        噪声: d.noise + '%',
      })}
      {l.kind === 'road' && (
        <>
          {project?.design.type === 'clover' && (
            <Ramps city={c} d={project.design} id={l.part!} key={l.part} />
          )}
          {project?.design.type === 'curve' && !project.design.elevated && (
            <JoinButton city={c} lot={l} />
          )}
          {!l.part && (
            <button className="action ghost wide" onClick={() => beginNavigation(selected)}>
              <Compass size={16} aria-hidden="true" />
              车道导航 · 选择终点
            </button>
          )}
          {project && (
            <p className="panel-note">
              {project.design.type === 'curve' && project.design.span?.single
                ? '单向匝道 · 最高 50 km/h'
                : '双向四车道'}{' '}
              · 整段限速及拆除。
              {project.design.type === 'clover' ? '匝道取独立限速和主线限速的较低值。' : ''}
            </p>
          )}
          <h4>限速 · {speedLimit(l)} km/h</h4>
          <div className="options four" role="group" aria-label="限速">
            {[30, 50, 60, 90].map((limit) => (
              <button
                key={limit}
                className={speedLimit(l) === limit ? 'active' : ''}
                aria-pressed={speedLimit(l) === limit}
                onClick={() => edit({ type: 'regulate', at: selected, limit })}
              >
                {limit}
              </button>
            ))}
          </div>
          {junction(c, l) && (
            <>
              <h4>路口控制 · 排队 {traffic?.waiting[key(l)] ?? 0} 辆</h4>
              <div className="options two" role="group" aria-label="路口控制">
                <button
                  className={l.control !== 'yield' ? 'active' : ''}
                  aria-pressed={l.control !== 'yield'}
                  onClick={() => edit({ type: 'regulate', at: selected, control: 'signal' })}
                >
                  红绿灯
                </button>
                <button
                  className={l.control === 'yield' ? 'active' : ''}
                  aria-pressed={l.control === 'yield'}
                  onClick={() => edit({ type: 'regulate', at: selected, control: 'yield' })}
                >
                  交替让行
                </button>
              </div>
              {l.control !== 'yield' && <SignalPanel key={key(l)} lot={l} />}
            </>
          )}
          <button
            className="action ghost wide"
            onClick={() => {
              tool('inspect')
              configure({ layer: 'traffic' })
            }}
          >
            <Layers3 size={16} aria-hidden="true" />
            实时交通
          </button>
        </>
      )}
      {business(l) &&
        rows({
          '在岗 / 岗位': a.staff + ' / ' + a.jobs,
          营业额: '¥ ' + fmt(a.sales),
          成本: '¥ ' + fmt(a.expenses),
          企业税: '¥' + a.levy,
          净利润: signed(a.profit) + ' / 日',
        })}
      {['metro', 'rail', 'bus'].includes(l.kind) && (
        <button
          className="action ghost wide"
          onClick={() => {
            tool('inspect')
            configure({ layer: 'transit' })
          }}
        >
          <Route size={16} aria-hidden="true" />
          查看公交线网
        </button>
      )}
      {l.kind === 'home' && rows({ 可住人数: [0, 32, 96, 224][l.level] })}
      {l.kind !== 'road' && (
        <button className="action ghost wide" onClick={() => tool('move')}>
          <Move size={16} aria-hidden="true" />
          搬迁 · ¥100
        </button>
      )}
      <button
        className="action danger wide"
        disabled={!!l.ports || !!l.under}
        onClick={() => {
          edit({ type: 'remove', at: selected })
          tool('inspect')
        }}
      >
        <Trash2 size={16} aria-hidden="true" />
        {l.under
          ? '请先拆除上方高架'
          : l.ports
            ? '请先拆除相连的专用路段'
            : (project ? '整段拆除' : '拆除') +
              ' · 返还 ¥' +
              fmt(project ? Math.floor(project.price * 0.4) : catalogue[l.kind].cost * 0.5)}
      </button>
    </Card>
  )
}

export function Panels() {
  const { city: c, panel: p, selected, tool: t } = useGame()
  if (!c) return null
  if (p === 'atlas')
    return (
      <Card title="区域地图" eyebrow="REGION OVERVIEW" place="right">
        <Atlas city={c} />
      </Card>
    )
  if (p === 'city') return <MenuPanel />
  if (p === 'files' || p === 'new' || p === 'help') return null
  if (p === 'residents') return <Residents />
  if (p === 'charts') return <StatsPanel />
  if (p === 'layers') return <LayersPanel />
  if (p === 'streets') return <RoadsPanel />
  if (p === 'services') return <ServicesPanel />
  if (p === 'transit') return <TransitPanel />
  if (selected && t === 'inspect') return <Inspector />
  return null
}
