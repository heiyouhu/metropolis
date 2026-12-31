import { ArrowRight, Bird, Check, ChartNoAxesCombined, Layers3, X } from 'lucide-react'
import { configure, panel, hideAdvisor, tool, useGame } from '../session'
import { guideCopy, guideState, type GuideAction } from './guide'
import { cx } from './shared'

function run(action: GuideAction) {
  if (action === 'road') tool('road')
  else if (action === 'home') tool('home')
  else if (action === 'shop') tool('shop')
  else if (action === 'industry') tool('plant')
  else if (action === 'speed') configure({ speed: 4 })
  else if (action === 'stats') panel('charts')
  else if (action === 'layers') panel('layers')
  else if (action === 'services') panel('services')
}

export function Advisor() {
  const { city, stats } = useGame()
  if (!city || !stats) return null
  const guide = guideState(city, stats)
  const step = guide.current

  return (
    <section className="advisor surface" data-testid="advisor" aria-label="城市顾问">
      <div className="advisor-head">
        <span className="advisor-avatar" aria-hidden="true">
          <Bird size={21} strokeWidth={1.9} />
        </span>
        <div className="advisor-title">
          <span className="eyebrow">城市顾问</span>
          <strong>{guide.allDone ? '起步完成' : '一步一步，建起一座城'}</strong>
        </div>
        <span className="advisor-count">
          {guide.allDone ? '4 / 4' : guide.currentIndex + 1 + ' / ' + guide.total}
        </span>
        <button
          className="icon-btn advisor-close"
          aria-label="收起顾问"
          title="收起顾问"
          onClick={hideAdvisor}
        >
          <X size={17} />
        </button>
      </div>

      <ol className="advisor-steps" aria-label="起步任务">
        {guide.steps.map((s, i) => (
          <li
            key={s.key}
            className={cx(s.done && 'done', guide.current?.key === s.key && 'current')}
            aria-current={guide.current?.key === s.key ? 'step' : undefined}
          >
            <span className="step-dot">{s.done ? <Check size={12} strokeWidth={3} /> : i + 1}</span>
            <span className="step-label">{s.label}</span>
          </li>
        ))}
      </ol>

      {step ? (
        <>
          <div className="advisor-copy">
            <h3>{step.title}</h3>
            <p>{step.body}</p>
          </div>
          <div className="advisor-actions">
            {step.key === 'road' && (
              <button className="action primary" onClick={() => run('road')}>
                开始铺路
                <ArrowRight size={15} />
              </button>
            )}
            {step.key === 'home' && (
              <button className="action primary" onClick={() => run('home')}>
                规划住宅
                <ArrowRight size={15} />
              </button>
            )}
            {step.key === 'jobs' && (
              <>
                <button className="action primary" onClick={() => run('shop')}>
                  选择商业
                  <ArrowRight size={15} />
                </button>
                <button className="action ghost" onClick={() => run('industry')}>
                  选择工业
                </button>
              </>
            )}
            {step.key === 'grow' && (
              <>
                <button className="action primary" onClick={() => run('speed')}>
                  加速观察
                  <ArrowRight size={15} />
                </button>
                <button className="action ghost" onClick={() => run('stats')}>
                  城市概览
                </button>
              </>
            )}
          </div>
          <p className="advisor-tip">
            {step.key === 'road'
              ? guideCopy.roadTip
              : step.key === 'home'
                ? guideCopy.homeTip
                : step.key === 'jobs'
                  ? guideCopy.jobsTip
                  : guideCopy.growTip}
          </p>
        </>
      ) : (
        <>
          <div className="advisor-copy">
            <h3>{guideCopy.completeTitle}</h3>
            <p>{guideCopy.completeBody}</p>
          </div>
          <div className="advisor-actions">
            <button className="action primary" onClick={() => run('stats')}>
              <ChartNoAxesCombined size={15} />
              城市概览
            </button>
            <button className="action ghost" onClick={() => run('layers')}>
              <Layers3 size={15} />
              数据图层
            </button>
          </div>
        </>
      )}
    </section>
  )
}
