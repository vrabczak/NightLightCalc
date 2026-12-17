import test from 'node:test'
import assert from 'node:assert/strict'
import { flightPath, flightPosition, planFlight, sampleFlight } from '../src/flight-plan.ts'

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

test('aircraft follows unnamed track bends, turns on arrival and clamps before and after the flight', () => {
  const plan = planFlight({ points: [
    point(0, { time: 0 }), point(1, { name: '' }), point(1, { lat: 1, time: 2 * hour }),
  ] }, 100)
  assert.deepEqual(flightPosition(plan, -1), { lat: 0, lng: 0, bearing: 90, distanceNm: 0 })
  const turn = plan.points[1]
  assert.deepEqual(flightPosition(plan, turn.elapsedMs), { lat: 0, lng: 1, bearing: 0, distanceNm: turn.distanceNm })
  assert.ok(Math.abs(flightPosition(plan, 1.5 * hour).lat - 0.5) < 1e-8)
  assert.deepEqual(flightPosition(plan, 3 * hour), { lat: 1, lng: 1, bearing: 0, distanceNm: plan.points[2].distanceNm })
  assert.ok(flightPath(plan).some(p => p.lat === 0 && p.lng === 1))
})

test('holds and repeated fixes keep the aircraft stationary with the outgoing or final inbound course', () => {
  const plan = planFlight({ points: [
    point(0), point(0, { delayHours: 0.5 }), point(1, { delayHours: 0.5 }),
    point(1), point(1, { lat: -1 }), point(1, { lat: -1 }),
  ] }, equatorDegree)
  assert.deepEqual(flightPosition(plan, hour / 4), { lat: 0, lng: 0, bearing: 90, distanceNm: 0 })
  assert.ok(Math.abs(flightPosition(plan, hour).lng - 0.5) < 1e-8)
  assert.deepEqual(flightPosition(plan, 1.75 * hour), { lat: 0, lng: 1, bearing: 180, distanceNm: plan.points[2].distanceNm })
  assert.equal(flightPosition(plan, 4 * hour).bearing, 180)
})

test('map line and marker share a continuous longitude and the compass follows the great-circle tangent', () => {
  const plan = planFlight({ points: [point(160, { lat: 60, time: 0 }), point(-160, { lat: 60, time: hour })] }, 100)
  const path = flightPath(plan)
  assert.ok(path.length > 2)
  assert.ok(path.every((p, i) => !i || Math.abs(path[i - 1].lng - p.lng) < 1))
  const middle = flightPosition(plan, hour / 2)
  assert.ok(middle.lat > 61)
  assert.ok(Math.abs(middle.lng - 180) < 1e-8)
  assert.ok(Math.abs(middle.bearing - 90) < 1e-8)
  assert.ok(flightPosition(plan, 0).bearing < 90)
  assert.ok(flightPosition(plan, hour).bearing > 90)
  assert.equal(flightPosition(plan, hour).lng, 200)
  assert.deepEqual(path.at(-1), { lat: 60, lng: 200 })
})
