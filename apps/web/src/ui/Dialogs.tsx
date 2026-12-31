import { useEffect, useState } from 'react'
import {
  ArrowRight,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  FolderOpen,
  MapPin,
  Sparkles,
} from 'lucide-react'
import { createCity, regionCity, stackCity, hubCity } from '@metro/simulation'
import { openCity, panel } from '../session'
import { list, type Save as SaveRow } from '../db'
import { Dialog, fmt } from './shared'

const terrains = [
  { seed: 0, name: '澜湾', detail: '开阔海湾 · 缓坡平原', hint: '适合第一次建城' },
  { seed: 2, name: '长河', detail: '河谷穿行 · 平坦台地', hint: '沿河舒展街区' },
  { seed: 5, name: '翠湖', detail: '湖岸林地 · 安静腹地', hint: '围湖造一座小城' },
]

const demoMode = () =>
  typeof window !== 'undefined' && new URLSearchParams(location.search).has('demo')

function TerrainArt({ variant }: { variant: number }) {
  return (
    <svg className="terrain-art" viewBox="0 0 176 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <rect width="176" height="104" fill="#1a4955" />
      {variant === 0 && (
        <>
          <path d="M0 0H97C107 24 125 37 146 48C161 56 167 77 176 92V104H0Z" fill="#52785b" />
          <path d="M0 0H92C101 23 118 36 139 48" fill="none" stroke="#cfe1b9" strokeOpacity=".35" strokeWidth="1" />
          <path d="M0 24H62C72 38 82 46 92 54" fill="none" stroke="#f3d388" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="62" cy="38" r="3.2" fill="#f6cf75" />
          <circle cx="92" cy="54" r="3.2" fill="#f6cf75" />
          <path d="M10 74C32 67 55 70 78 82C86 86 92 92 96 104" fill="none" stroke="#92b49a" strokeOpacity=".35" />
          <path d="M0 86C24 79 46 82 62 92" fill="none" stroke="#92b49a" strokeOpacity=".25" />
          <path d="M126 36C128 27 132 18 139 10" fill="none" stroke="#f3d388" strokeOpacity=".35" strokeDasharray="2 5" />
        </>
      )}
      {variant === 1 && (
        <>
          <rect width="176" height="104" fill="#52785b" />
          <path d="M78 -4C102 22 45 42 70 65C86 80 99 92 118 108" fill="none" stroke="#1a4955" strokeWidth="27" />
          <path d="M78 -4C102 22 45 42 70 65C86 80 99 92 118 108" fill="none" stroke="#8fc4c2" strokeOpacity=".35" strokeWidth="1.5" />
          <path d="M30 12C44 32 29 54 30 80" fill="none" stroke="#f3d388" strokeWidth="2" strokeDasharray="5 4" />
          <path d="M30 44H58" fill="none" stroke="#f3d388" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="30" cy="44" r="3.2" fill="#f6cf75" />
          <circle cx="30" cy="12" r="2.2" fill="#f6cf75" />
          <circle cx="30" cy="80" r="2.2" fill="#f6cf75" />
          <path d="M108 22C128 36 140 54 150 78" fill="none" stroke="#92b49a" strokeOpacity=".35" />
          <path d="M130 18C146 34 156 46 170 56" fill="none" stroke="#92b49a" strokeOpacity=".25" />
        </>
      )}
      {variant === 2 && (
        <>
          <rect width="176" height="104" fill="#52785b" />
          <path d="M88 34C119 20 152 36 157 57C162 79 124 93 96 82C70 72 66 46 88 34Z" fill="#1a4955" />
          <path d="M98 44C118 34 141 42 145 58C148 72 126 82 104 75C84 69 82 51 98 44Z" fill="none" stroke="#8fc4c2" strokeOpacity=".32" />
          <path d="M20 18C42 34 46 58 36 88" fill="none" stroke="#f3d388" strokeWidth="2" strokeDasharray="5 4" />
          <path d="M36 54C54 52 70 50 84 44" fill="none" stroke="#f3d388" strokeWidth="2" strokeDasharray="5 4" />
          <circle cx="36" cy="54" r="3.2" fill="#f6cf75" />
          <circle cx="84" cy="44" r="3" fill="#f6cf75" />
          <circle cx="20" cy="18" r="2" fill="#f6cf75" />
          <path d="M0 90C28 82 43 88 62 98" fill="none" stroke="#92b49a" strokeOpacity=".3" />
        </>
      )}
      <path d="M0 0V104H176" fill="none" stroke="#fff" strokeOpacity=".08" />
    </svg>
  )
}

export function NewCityDialog() {
  const [name, setName] = useState('临海新城')
  const [seed, setSeed] = useState(0)
  const [examples, setExamples] = useState(demoMode)
  const ready = name.trim().length > 0

  return (
    <Dialog title="新建城市" eyebrow="NEW CITY · 新城规划" className="new-city-dialog" onClose={() => panel(null)}>
      <div className="new-city">
        <div className="new-city-main">
          <div className="new-city-lead">
            <span className="kicker">从一片空地开始</span>
            <h2>
              给这座新城，
              <br />
              起一个名字。
            </h2>
            <p>
              没有预置的道路与楼群，只有土地、树和一片海。
              <br />
              第一笔由你落下。
            </p>
          </div>

          <label className="city-field">
            <span>城市名称</span>
            <div className="city-input-wrap">
              <input
                value={name}
                maxLength={16}
                placeholder="输入城市名称"
                onChange={(e) => setName(e.target.value)}
                aria-label="城市名称"
              />
              <small>{name.trim().length} / 16</small>
            </div>
          </label>

          <fieldset className="terrain-picker">
            <legend>选择地形</legend>
            <div className="terrain-grid">
              {terrains.map((t, i) => (
                <button
                  type="button"
                  key={t.seed}
                  aria-label={t.name}
                  aria-pressed={seed === i}
                  className={'terrain-card' + (seed === i ? ' active' : '')}
                  onClick={() => setSeed(i)}
                >
                  <span className="terrain-thumb">
                    <TerrainArt variant={i} />
                    <span className="terrain-check" aria-hidden="true">
                      {seed === i ? '已选' : t.hint}
                    </span>
                  </span>
                  <span className="terrain-name">
                    {t.name}
                    <i aria-hidden="true" />
                  </span>
                  <small>{t.detail}</small>
                </button>
              ))}
            </div>
          </fieldset>

          <div className="start-meta">
            <span><b>¥80,000</b> 启动资金</span>
            <i aria-hidden="true" />
            <span><b>193 × 193</b> 可建设地块</span>
            <i aria-hidden="true" />
            <span>自动保存到本机</span>
          </div>

          <button
            className="action primary start-btn"
            disabled={!ready}
            onClick={() => openCity(createCity(name, [0, 2, 5][seed]))}
          >
            开始建设
            <ArrowRight size={17} aria-hidden="true" />
          </button>

          <details className="examples" open={examples} onToggle={(e) => setExamples(e.currentTarget.open)}>
            <summary>
              <span>
                <Sparkles size={15} aria-hidden="true" />
                想先看看成熟城市？
              </span>
              <small>示例地图 · 可选</small>
              <ChevronDown size={16} aria-hidden="true" />
            </summary>
            <div className="example-grid">
              <button aria-label="打开新的示范城" onClick={() => openCity(createCity('澜湾市', 0, true))}>
                <strong>打开新的示范城</strong>
                <span>完整都会 · 六千居民的海岸城市</span>
              </button>
              <button aria-label="海岬立交 · 双层互通" onClick={() => openCity(stackCity())}>
                <strong>海岬立交 · 双层互通</strong>
                <span>双向主线与四向匝道</span>
              </button>
              <button aria-label="云港枢纽 · 苜蓿叶立交" onClick={() => openCity(hubCity())}>
                <strong>云港枢纽 · 苜蓿叶立交</strong>
                <span>苜蓿叶立交 · 匝道编辑</span>
              </button>
              <button aria-label="海湾都市圈 · 扩展大城" onClick={() => openCity(regionCity(true))}>
                <strong>海湾都市圈 · 扩展大城</strong>
                <span>三城联动 · 五万居民</span>
              </button>
              <button aria-label="临港都会区 · 三城联动" onClick={() => openCity(regionCity())}>
                <strong>临港都会区 · 三城联动</strong>
                <span>区域都市圈 · 2 万居民</span>
              </button>
            </div>
          </details>
        </div>

        <aside className="new-city-art" aria-label="规划手记">
          <div className="art-top">
            <span className="eyebrow">规划手记</span>
            <span>01 — 04</span>
          </div>
          <h3>
            一座城，
            <br />
            从一条街开始。
          </h3>
          <div className="plan-sketch" aria-hidden="true">
            <svg viewBox="0 0 360 250" fill="none">
              <rect width="360" height="250" fill="#173d44" />
              <path d="M0 0H232C250 44 276 72 314 94C333 106 345 134 360 158V250H0Z" fill="#2e574d" />
              <path d="M0 0H218C236 44 260 74 298 96C318 108 333 136 348 160" stroke="#d8e3b5" strokeOpacity=".28" />
              <path d="M0 48H154C174 74 186 94 206 112" stroke="#d8e3b5" strokeOpacity=".2" />
              <path d="M0 174C52 156 96 164 146 190C170 202 184 224 192 250" stroke="#d8e3b5" strokeOpacity=".22" />
              <path d="M0 204C48 188 88 194 126 218" stroke="#d8e3b5" strokeOpacity=".16" />
              <path d="M42 198C84 150 112 102 178 80C228 64 272 88 318 70" stroke="#f6cb6f" strokeWidth="4" strokeLinecap="round" strokeDasharray="10 8" />
              <path d="M122 120C142 146 170 162 218 164" stroke="#f6cb6f" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="8 7" />
              <circle cx="42" cy="198" r="6.5" fill="#f8d485" stroke="#173d44" strokeWidth="3" />
              <circle cx="122" cy="120" r="6.5" fill="#f8d485" stroke="#173d44" strokeWidth="3" />
              <circle cx="178" cy="80" r="5.5" fill="#f8d485" stroke="#173d44" strokeWidth="3" />
              <circle cx="318" cy="70" r="5.5" fill="#f8d485" stroke="#173d44" strokeWidth="3" />
              <circle cx="218" cy="164" r="5.5" fill="#f8d485" stroke="#173d44" strokeWidth="3" />
              <circle cx="300" cy="34" r="20" fill="#f6cb6f" fillOpacity=".23" />
              <circle cx="300" cy="34" r="11" fill="#f6cb6f" fillOpacity=".7" />
            </svg>
            <span className="sketch-tag">第一笔 · 主街</span>
          </div>
          <ol className="art-steps">
            <li>
              <span>01</span>
              <div><b>落下第一条街</b><small>拖动铺路，路口会自然生成</small></div>
            </li>
            <li>
              <span>02</span>
              <div><b>安排住宅与岗位</b><small>沿街放置住宅、商业与工业</small></div>
            </li>
            <li>
              <span>03</span>
              <div><b>为街区添上公共空间</b><small>公园、水电与市政服务支撑增长</small></div>
            </li>
            <li>
              <span>04</span>
              <div><b>看着居民搬进来</b><small>打开概览，观察收支与出行</small></div>
            </li>
          </ol>
          <p className="art-note">城市会慢慢长成你的样子，不必急着填满它。</p>
        </aside>
      </div>
    </Dialog>
  )
}

export function LibraryDialog() {
  const [saves, setSaves] = useState<SaveRow[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    list()
      .then(setSaves)
      .catch((e) => setError(String(e)))
  }, [])
  return (
    <Dialog title="载入城市" eyebrow="MY CITIES · 我的城市" className="library-dialog" onClose={() => panel(null)}>
      <p className="dialog-lede">选择一个本地存档继续。载入前会自动把当前城市收进「上一座城市」。</p>
      <div className="save-list">
        {saves.map(({ id, stamp, city }) => (
          <button className="entry save-entry" key={id} onClick={() => openCity(id)}>
            <span className="save-emblem" aria-hidden="true">
              <MapPin size={18} />
            </span>
            <span className="save-copy">
              <strong>
                {city.name}
                {id === 'backup' && <em>上一座城市</em>}
              </strong>
              <small>
                {new Date(stamp).toLocaleString('zh-CN', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                · 第 {Math.floor(city.tick / 24) + 1} 天
              </small>
            </span>
            <span className="save-pop">
              <b>{fmt(city.pop)}</b> 人
            </span>
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        ))}
      </div>
      {!saves.length && (
        <div className="dialog-empty">
          <span aria-hidden="true">
            <FolderOpen size={24} />
          </span>
          <strong>{error || '这里还没有手动存档'}</strong>
          <p>在城市里点击右上角保存图标，就会留下一份可以随时回来的快照。</p>
        </div>
      )}
      <p className="dialog-note">
        <CircleHelp size={14} aria-hidden="true" />
        自动存档会在刷新页面时恢复；手动快照会一直保留在这里。
      </p>
    </Dialog>
  )
}

const shortcuts: [string, string][] = [
  ['平移地图', '左键拖动 / WASD'],
  ['旋转 · 俯仰', '右键拖动 / Q E'],
  ['缩放 · 复位', '滚轮 / H'],
  ['切换工具', 'R 道路 / B 拆除'],
  ['暂停 · 调速', '空格 / 1 2 3'],
]

const buildShortcuts: [string, string][] = [
  ['铺设道路', '拖动，或依次点起点与终点'],
  ['切换道路种类', '再点一次「道路」'],
  ['曲线道路', '起点 → 终点 → 拖动控制点 → 点击'],
  ['自由立交', '依次点起点、终点与控制点'],
  ['苜蓿叶立交', '点击中心，四端接路'],
  ['编辑匝道', '选择立交 → 编辑匝道'],
  ['信号配时', '选路口 → 调节 → 应用'],
  ['车道导航', '选起点道路 → 导航 → 点终点'],
  ['搬迁 · 拆除', '选择对象后执行 / Esc 退出'],
]

export function HelpDialog() {
  return (
    <Dialog title="操作指南" eyebrow="FIELD GUIDE · 建造手册" className="help-dialog" onClose={() => panel(null)}>
      <div className="help-grid">
        <section>
          <h4>镜头与时间</h4>
          <div className="shortcut-list">
            {shortcuts.map(([label, keys]) => (
              <div key={label}>
                <span>{label}</span>
                <kbd>{keys}</kbd>
              </div>
            ))}
          </div>
        </section>
        <section>
          <h4>建造与规划</h4>
          <div className="shortcut-list">
            {buildShortcuts.map(([label, keys]) => (
              <div key={label}>
                <span>{label}</span>
                <kbd>{keys}</kbd>
              </div>
            ))}
          </div>
        </section>
        <section className="help-notes">
          <h4>城市怎样运转</h4>
          <p>住宅、商铺和工厂须紧邻道路。道路连通决定就业范围，轨道站能连接分离的就业区。</p>
          <p>公园提高地价，污染降低地价。高入住率、高幸福度的街区会逐渐升级；水电是城市扩张的基础。</p>
          <p>持续拥堵会降低幸福度。点击右侧「数据图层」查看交通、地价与污染；区域地图可以快速跳转。</p>
          <p>同类车站按建造顺序配对连线；公交需要可达道路。立交沿绘制方向架高，隧道可以穿山，水面会自动建桥。</p>
        </section>
      </div>
    </Dialog>
  )
}
