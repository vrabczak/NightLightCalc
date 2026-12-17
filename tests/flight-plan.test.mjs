import test from 'node:test'
import assert from 'node:assert/strict'
import { planFlight, sampleFlight } from '../src/flight-plan.ts'

const equatorDegree = 6371000 * Math.PI / 180 / 1852
const hour = 3600000
const point = (lng, overrides) => ({ lat: 0, lng, name: String(lng), delayHours: 0, ...overrides })

test('Leaflet4Flight ETA at a later point counts inbound GS and outbound delay across midnight', () => {
  const plan = planFlight({
    date: '2026-02-01', eta: { hours: 0, index: 1 },
    points: [point(0, { delayHours: 0.25 }), point(1, { speedKt: equatorDegree }), point(3, { speedKt: equatorDegree * 2 })],
  }, 100)
  assert.equal(plan.time, '22:45:00')
  assert.equal(plan.date, '2026-02-01')
  assert.equal(plan.usesSpeed, false)
  assert.deepEqual(plan.points.map(p => Math.round(p.elapsedMs)), [0, 1.25 * hour, 2.25 * hour])
  const samples = sampleFlight(plan, 6)
  assert.equal(samples[0].distanceNm, 0)
  assert.equal(samples[1].distanceNm, 0)
  assert.equal(samples[1].elapsedMs, hour / 4)
  assert.ok(Math.abs(samples[2].lng - 0.5) < 1e-8)
  assert.equal(Math.round(samples[2].elapsedMs), 0.75 * hour)
  assert.equal(samples.at(-1), plan.points[2])
})

test('timed GPX uses actual timestamp differences and interpolates gaps by distance', () => {
  const time = Date.parse('2026-12-31T23:59:30Z')
  const points = [point(0, { time }), point(1), point(4, { time: time + hour }), point(5, { time: time + 2 * hour })]
  const plan = planFlight({ points }, 100)
  assert.equal(plan.time, '23:59:30')
  assert.equal(plan.date, '2026-12-31')
  assert.equal(plan.usesSpeed, false)
  assert.deepEqual(plan.points.map(p => Math.round(p.elapsedMs)), [0, hour / 4, hour, 2 * hour])
  const samples = sampleFlight(plan, 2)
  assert.deepEqual(samples.map(p => p.name), ['0', '1', '', '4', '5'])
  assert.equal(Math.round(samples[2].elapsedMs), 0.625 * hour)
})

test('untimed GPX needs takeoff and uses editable GS along the shorter arc across the date line', () => {
  const route = { points: [point(179), point(-179)] }
  const plan = planFlight(route, 100)
  assert.equal(plan.time, undefined)
  assert.equal(plan.usesSpeed, true)
  assert.ok(Math.abs(plan.points[1].distanceNm - 2 * equatorDegree) < 1e-8)
  const middle = sampleFlight(plan, 2)[1]
  assert.equal(Math.abs(middle.lng), 180)
  assert.equal(middle.elapsedMs, planFlight(route, 200).points[1].elapsedMs)
})

test('zero distance, decreasing times and zero fallback speed are rejected', () => {
  assert.throws(() => planFlight({ points: [point(1), point(1)] }, 100))
  assert.throws(() => planFlight({ points: [point(1, { time: 1000 }), point(2, { time: 0 })] }, 100))
  assert.throws(() => planFlight({ points: [point(1), point(2)] }, 0))
})

test('average GS fills only missing legs and leaves the supplied speeds intact', () => {
  const route = { points: [point(0), point(1), point(2, { speedKt: 150 })], eta: { hours: 22.5, index: 0 } }
  for (const speed of [100, 120]) {
    const plan = planFlight(route, speed)
    assert.equal(plan.time, '22:30:00')
    assert.equal(plan.usesSpeed, true)
    assert.ok(Math.abs(plan.points[2].elapsedMs / hour - equatorDegree * (1 / speed + 1 / 150)) < 1e-8)
  }
})
