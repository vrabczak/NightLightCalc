import assert from 'node:assert/strict'
import test from 'node:test'
import { zodiacalLightMlx } from '../src/zodiacal-light.ts'

// Reference integral from the original Leinert et al. (1998) Table 16.
// Interpolate log S10 at 1° cell centres, convert each direction to RA/Dec
// and altitude, then integrate with optical depth 0.075 and solid-angle
// weight cos(β) dβ dλ. This checks the coarser grid and the zenith rotation.
test('zodiacal light matches 1° quadrature within 1% at night', () => {
  // UTC, local sidereal angle (rad), geographic latitude (°), expected mlx
  for (const [utc, sidereal, latitude, expected] of [
    ['2026-12-08T20:00Z', 0.58622044, -24.95, 0.27228], // NamibRand, 16° E
    ['2026-12-09T01:00Z', 1.89880129, -24.95, 0.24359],
    ['2027-03-09T19:00Z', 1.86189279, 50.0755, 0.30437], // Prague, 14.4378° E
    ['2027-03-09T23:00Z', 2.91195747, 50.0755, 0.23786],
    ['2026-06-21T00:00Z', 4.69854035, -90, 0.21489],
    ['2026-12-21T00:00Z', 1.56346594, 90, 0.23065],
  ]) {
    const days = (Date.parse(utc) - Date.UTC(2000, 0, 1, 12)) / 86_400_000
    const actual = zodiacalLightMlx(days, sidereal, latitude * Math.PI / 180)
    assert.ok(Math.abs(actual / expected - 1) < 0.01, `${utc} at ${latitude}°: ${actual} mlx`)
  }
})
