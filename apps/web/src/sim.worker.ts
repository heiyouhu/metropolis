import {
  apply,
  markets,
  network,
  mobility,
  stats,
  step,
  valid,
  type City,
  type Command,
  type Response,
} from '@metro/simulation'
const send = (reply: Response) => postMessage(reply)
let watched = -1
let city: City,
  speed = 0,
  market: ReturnType<typeof markets>
let drivers: ReturnType<typeof mobility>,
  frames = 0
function emit(rebuild: boolean, reset = false, message = '') {
  if (rebuild) market = markets(city)
  const { lots, ...summary } = city
  const data = { summary, stats: stats(city, market), reset, message }
  if (!rebuild) {
    send({ ...data, lots: null, routing: null })
    return
  }
  const routing = network(city)
  drivers = mobility(city, routing, reset ? undefined : drivers?.state())
  if (reset) watched = -1
  drivers.watch(watched)
  send({ ...data, lots, routing })
  send({ motion: drivers.sample(true) })
}
self.onmessage = ({ data }: MessageEvent<Command>) => {
  try {
    if (data.type === 'watch') {
      watched = data.index
      drivers.watch(watched)
      send({ motion: drivers.sample(true) })
      return
    }
    if (data.type === 'speed') {
      if ([0, 1, 2, 4].includes(data.speed)) speed = data.speed
      return
    }
    if (data.type === 'open') {
      if (!valid(data.city)) throw Error('城市数据异常')
      city = data.city
      emit(true, true)
    } else {
      const { cost, error } = apply(city, data.edit)
      if (error) {
        postMessage({ error })
        return
      }
      emit(
        data.edit.type !== 'tax',
        false,
        data.edit.type === 'regulate'
          ? '交通管制已更新'
          : data.edit.type === 'tax'
            ? '税率已调整'
            : cost === 0
              ? '道路已连接'
              : (cost > 0 ? '支出 −' : '返还 +') + '¥' + Math.abs(cost).toLocaleString(),
      )
    }
  } catch (e) {
    postMessage({ error: String(e) })
  }
}
setInterval(() => {
  if (!city || !speed) return
  const report = drivers.report()
  city.congestion = (city.congestion ?? 0) * 0.88 + (report.active >= 10 ? report.jam : 0) * 0.12
  let changed = false
  for (let i = 0; i < speed; i++)
    if (step(city, market)) {
      changed = true
      market = markets(city)
    }
  emit(changed)
}, 1000)

setInterval(() => {
  if (!drivers || !speed) return
  for (let i = 0; i < speed; i++) drivers.advance(0.05)
  send({ motion: drivers.sample(++frames % 10 === 0) })
}, 50)
