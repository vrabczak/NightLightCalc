import assert from 'node:assert/strict'
import test from 'node:test'
import { getClearSkyIlluminance, getIlluminance, lorenzSkyglowMlx } from '../src/illuminance.ts'
import { formatIlluminance } from '../src/illuminance-display.ts'

test('display shows zero below 0.01 millilux and rounds faint light to hundredths', () => {
  assert.equal(formatIlluminance(0), '0\u00a0mlx')
  assert.equal(formatIlluminance(0.0099), '0\u00a0mlx')
  assert.equal(formatIlluminance(0.01), '0,01\u00a0mlx')
  assert.equal(formatIlluminance(0.015), '0,02\u00a0mlx')
})

test('display switches from millilux to lux at one lux', () => {
  assert.equal(formatIlluminance(0.5), '0,50\u00a0mlx')
  assert.equal(formatIlluminance(990), '990\u00a0mlx')
  assert.equal(formatIlluminance(1000), '1,0\u00a0lx')
  assert.equal(formatIlluminance(5000), '5,0\u00a0lx')
})

test('updated geometry stays within 1 mlx of each printed Figure 3 value', () => {
  const light = getClearSkyIlluminance(new Date('1987-05-11T22:15:00Z'), 58, -4)
  for (const [source, original] of Object.entries({ sun: 27.8, moon: 31.7, total: 60.0 })) {
    assert.ok(Math.abs(light[source] - original) < 1, source)
  }
})

test('METAR cloud cover attenuates each source and the total in the twilight example', () => {
  const date = new Date('1987-05-11T22:15:00Z')
  const clear = getClearSkyIlluminance(date, 58, -4)
  assert.deepEqual(getIlluminance(date, 58, -4), clear)
  const fractions = { SKC: 1, FEW: 7 / 8, SCT: 17 / 24, BKN: 1 / 2, OVC: 1 / 3 }
  for (const [cover, fraction] of Object.entries(fractions)) {
    const light = getIlluminance(date, 58, -4, cover)
    for (const source of ['sun', 'moon', 'stars', 'otherBackground', 'total']) {
      assert.ok(Math.abs(light[source] - clear[source] * fraction) < 1e-10, `${cover} ${source}`)
    }
    assert.ok(Math.abs(light.total - (light.sun + light.moon + light.stars + light.otherBackground)) < 1e-10)
  }
})

test('USNO Circular 171, Table A, case III: tropical daylight', () => {
  const light = getClearSkyIlluminance(new Date('1986-12-18T21:00:00Z'), -23.4, -135.8)
  assert.ok(Math.abs(light.sun / 1000 - 123786) < 5) // original printed lux, new solar position
  assert.ok(light.moon < 0.001)
})

test('scattered moonlight fades below the horizon after moonset in Prague', () => {
  const at = time => getClearSkyIlluminance(new Date('2026-12-24T' + time + ':00Z'), 50.0755, 14.4378).moon
  const above = at('07:30')
  const below = at('08:00')
  const lower = at('08:20')
  assert.ok(above > below && below > lower && lower > 0)
})

test('dark-sky total includes the stellar contribution exactly once', () => {
  const light = getClearSkyIlluminance(new Date('2026-12-09T23:00:00Z'), 50.0755, 14.4378)
  assert.equal(light.stars, 0.14)
  assert.equal(light.otherBackground, 0.36)
  assert.ok(Math.abs(light.total - 0.5) < 1e-8)
  assert.equal(light.total, light.sun + light.moon + light.stars + light.otherBackground)
})

test('Prague skyglow is an optional additive clear-sky estimate for every cloud setting', () => {
  const date = new Date('2026-12-09T23:00:00Z')
  const estimate = lorenzSkyglowMlx(36.22432173) // Lorenz 2025 at the initial Prague coordinates.
  assert.equal(estimate.toFixed(1), '39.1')
  assert.equal(lorenzSkyglowMlx(0), 0)
  for (const cover of ['SKC', 'FEW', 'SCT', 'BKN', 'OVC']) {
    const natural = getIlluminance(date, 50.0755, 14.4378, cover)
    const combined = getIlluminance(date, 50.0755, 14.4378, cover, estimate)
    assert.equal(natural.artificialSkyglow, 0)
    assert.deepEqual(combined, { ...natural, artificialSkyglow: estimate, total: natural.total + estimate })
  }
})
