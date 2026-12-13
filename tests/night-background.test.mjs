import assert from 'node:assert/strict'
import test from 'node:test'
import { getSky } from '../src/astronomy.ts'
import { getIlluminance } from '../src/illuminance.ts'
import { getNightBackground } from '../src/night-background.ts'

const prague = [50.0755, 14.4378]

test('the 6° star grid follows the full Gaia and Hipparcos sky as seen from each site', () => {
  // Independent sum over all 786432 input pixels using Astropy sidereal time
  // and angular separation from the zenith, with the same optical depth.
  for (const [utc, lat, lng, expected] of [
    ['2026-12-08T20:00Z', -24.95, 16, 0.164302],
    ['2026-12-09T01:00Z', -24.95, 16, 0.267292],
    ['2026-12-09T23:00Z', ...prague, 0.213611],
    ['2027-03-09T23:00Z', ...prague, 0.158803],
    ['2026-12-21T00:00Z', 90, 0, 0.207131],
    ['2026-06-21T00:00Z', -90, 0, 0.292511],
    ['2026-01-03T08:00Z', 10, -120, 0.237594],
  ]) {
    const { stars } = getNightBackground(new Date(utc), lat, lng)
    assert.ok(Math.abs(stars - expected) < 0.001, `${utc} at ${lat}°, ${lng}°: ${stars} mlx`)
  }
})

test('the change over a moonless night in NamibRand agrees with the GAMBONS example', () => {
  const background = utc => {
    const { stars, otherBackground } = getNightBackground(new Date(utc), -24.95, 16)
    return stars + otherBackground
  }
  // Model comparison from TODO.md, not field measurements. The two
  // calculations use different approximations for photometry and airglow.
  const evening = background('2026-12-08T20:00Z')
  const morning = background('2026-12-09T01:00Z')
  assert.ok(Math.abs(evening - 1.18) < 0.1)
  assert.ok(Math.abs(morning - 1.28) < 0.1)
  assert.ok(Math.abs(morning - evening - 0.10) < 0.02)
})

test('both components are continuous across UTC midnight and the date line', () => {
  const before = getNightBackground(new Date('2028-02-29T23:59:59Z'), 35, 180)
  const after = getNightBackground(new Date('2028-03-01T00:00:01Z'), 35, -180)
  for (const key of ['stars', 'otherBackground']) {
    assert.ok(Math.abs(before[key] - after[key]) < 0.0001)
  }
})

test('optimistic background replaces the USNO value before cloud attenuation, independently of the atlas', () => {
  const date = new Date('2026-12-09T23:00Z')
  const clear = getNightBackground(date, ...prague)
  const baseline = getIlluminance(date, ...prague)
  assert.equal(baseline.stars + baseline.otherBackground, 0.5)
  for (const [cover, transmission] of [['SKC', 1], ['FEW', 7 / 8], ['SCT', 17 / 24], ['BKN', 1 / 2], ['OVC', 1 / 3]]) {
    const fixed = getIlluminance(date, ...prague, cover)
    for (const city of [0, 39.1]) {
      const light = getIlluminance(date, ...prague, cover, city, 'optimistic')
      assert.deepEqual(light, getSky(date, ...prague, cover, city, 'optimistic').illuminance)
      assert.equal(light.sun, fixed.sun)
      assert.equal(light.moon, fixed.moon)
      if (city === 0 || cover === 'SKC') assert.equal(light.artificialSkyglow, city)
      assert.ok(Math.abs(light.stars - clear.stars * transmission) < 1e-12)
      assert.ok(Math.abs(light.otherBackground - clear.otherBackground * transmission) < 1e-12)
      const sum = fixed.sun + fixed.moon + (clear.stars + clear.otherBackground) * transmission + light.artificialSkyglow
      assert.ok(Math.abs(light.total - sum) < 1e-12)
    }
  }
})
