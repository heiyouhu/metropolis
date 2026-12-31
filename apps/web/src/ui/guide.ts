import type { City, Stats } from '@metro/simulation'

export type GuideKey = 'road' | 'home' | 'jobs' | 'grow'

export type GuideAction =
  | 'road'
  | 'home'
  | 'shop'
  | 'industry'
  | 'speed'
  | 'stats'
  | 'layers'
  | 'services'
  | 'parks'

export type GuideStep = {
  key: GuideKey
  label: string
  title: string
  body: string
  done: boolean
}

export type GuideState = {
  steps: GuideStep[]
  current?: GuideStep
  currentIndex: number
  completed: number
  total: number
  allDone: boolean
}

export function guideState(city: City, stats: Stats): GuideState {
  const done = [
    stats.roads > 0,
    stats.homes > 0,
    stats.shops + stats.industry + stats.offices > 0,
    city.pop > 0,
  ]
  const steps: GuideStep[] = [
    {
      key: 'road',
      label: '道路',
      title: '先铺下第一条街道',
      body: '按住鼠标拖出一段路，或依次点击起点和终点。道路会自然生成路口与车道。',
      done: done[0],
    },
    {
      key: 'home',
      label: '住宅',
      title: '让居民有地方安家',
      body: '选择住宅，点击紧邻道路的空地放置。住宅要接上路网，居民才会入住。',
      done: done[1],
    },
    {
      key: 'jobs',
      label: '就业',
      title: '为新城带来工作机会',
      body: '商业和工业同样需要沿路布局。它们提供岗位并贡献税收，让家庭愿意搬来。',
      done: done[2],
    },
    {
      key: 'grow',
      label: '迁入',
      title: '等待第一批居民迁入',
      body: '道路、住宅与岗位连通后，居民会在接下来的几天陆续入住。可以加快时间，观察城市苏醒。',
      done: done[3],
    },
  ]
  const currentIndex = steps.findIndex((s) => !s.done)
  return {
    steps,
    current: currentIndex < 0 ? undefined : steps[currentIndex],
    currentIndex,
    completed: steps.filter((s) => s.done).length,
    total: steps.length,
    allDone: currentIndex < 0,
  }
}

export const guideCopy = {
  completeTitle: '这座城市已经开始运转',
  completeBody: '起步任务已完成。继续完善公园、水电与公共服务，让街区按照自己的节奏生长。',
  roadTip: '灵感：先画主街，再让支路顺着主街生长。',
  homeTip: '住宅贴路而建，留出一点间距，街区会更舒展。',
  jobsTip: '把工业放在下风向，商业靠近住宅，通勤会更轻松。',
  growTip: '打开「财政与人口」，随时看看每日收支和居民出行。',
}
