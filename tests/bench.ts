import { createCity, network, step } from '@metro/simulation'
const c = createCity('压力测试', 0, true)
for (let scale = 0; scale < 2; scale++) {
  if (scale)
    for (let x = -20; x < 20; x++)
      for (let z = -20; z < 20; z++) {
        c.lots[x + ',' + z] = {
          kind: x % 3 === 0 || z % 3 === 0 ? 'road' : 'home',
          x,
          z,
          born: 0,
          level: 2,
        }
      }
  const t = performance.now()
  for (let i = 0; i < 240; i++) step(c)
  const b = performance.now()
  for (let i = 0; i < 5; i++) network(c)
  console.log({
    lots: Object.keys(c.lots).length,
    msPerTick: (b - t) / 240,
    msPerRouting: (performance.now() - b) / 5,
  })
}

import { mobility, regionCity, hubCity } from '@metro/simulation'
for (const city of [createCity('澜湾市', 0, true), regionCity(), hubCity(), regionCity(true)]) {
  const start = performance.now()
  const net = network(city)
  const drivers = mobility(city, net)
  const t = performance.now()
  for (let i = 0; i < 7200; i++) {
    if (i % 20 === 0) city.tick++
    drivers.advance(0.05)
  }
  const report = drivers.report()
  console.log({
    name: city.name,
    lots: Object.keys(city.lots).length,
    paths: net.routes.length,
    setupMs: t - start,
    residents: report.residents.housed,
    journeys: report.residents.completed,
    rerouted: report.rerouted,
    msPerTrafficStep: (performance.now() - t) / 7200,
    completedIn360s: report.completed,
    laneChanges: report.changes,
    parallel: report.parallel,
    queue: report.queued,
    active: report.active,
  })
}
