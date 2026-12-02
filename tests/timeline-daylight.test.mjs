import assert from 'node:assert/strict'
import test from 'node:test'
import * as SunCalc from 'suncalc'
import { getDaylightSegments } from '../src/timeline-daylight.ts'

const hour = 3_600_000
const start = Date.UTC(2026, 2, 20)
const end = start + 36 * hour

test('the Prague timeline switches at sunrise and sunset on both UTC dates', () => {
  const lat = 50.0755, lng = 14.4378
  const first = SunCalc.getTimes(new Date(start + 12 * hour), lat, lng)
  const next = SunCalc.getTimes(new Date(end), lat, lng)
  const sunrise = first.sunrise.getTime(), sunset = first.sunset.getTime()
  const nextSunrise = next.sunrise.getTime()
  assert.deepEqual(getDaylightSegments(start, end, lat, lng), [
    { start, end: sunrise, daylight: false },
    { start: sunrise, end: sunset, daylight: true },
    { start: sunset, end: nextSunrise, daylight: false },
    { start: nextSunrise, end, daylight: true },
  ])
  assert.deepEqual(getDaylightSegments(sunrise, sunset, lat, lng), [
    { start: sunrise, end: sunset, daylight: true },
  ])
  for (const [from, to, daylight] of [[sunrise - 90_000, sunrise - 60_000, false], [sunrise + 60_000, sunrise + 90_000, true]]) {
    assert.deepEqual(getDaylightSegments(from, to, lat, lng), [{ start: from, end: to, daylight }])
  }
})

test('daylight can span UTC midnight on either side of the date line', () => {
  for (const lng of [-179.9, 179.9]) {
    const first = SunCalc.getTimes(new Date(start), 0, lng, 0, 0)
    const next = SunCalc.getTimes(new Date(start + 24 * hour), 0, lng, 0, 0)
    assert.deepEqual(getDaylightSegments(start, end, 0, lng), [
      { start, end: first.sunset.getTime(), daylight: true },
      { start: first.sunset.getTime(), end: first.sunrise.getTime(), daylight: false },
      { start: first.sunrise.getTime(), end: next.sunset.getTime(), daylight: true },
      { start: next.sunset.getTime(), end, daylight: false },
    ])
  }
})

test('polar day and polar night each cover the entire timeline', () => {
  for (const [polarStart, daylight] of [[Date.UTC(2026, 5, 21), true], [Date.UTC(2026, 11, 21), false]]) {
    const polarEnd = polarStart + 36 * hour
    assert.deepEqual(getDaylightSegments(polarStart, polarEnd, 78.2, 15.6), [
      { start: polarStart, end: polarEnd, daylight },
    ])
  }
})
