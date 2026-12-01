import assert from 'node:assert/strict'
import test from 'node:test'
import { getClearSkyIlluminance } from '../src/illuminance.ts'
import { formatIlluminance } from '../src/illuminance-display.ts'

// Janiczek & DeYoung, USNO Circular 171 (1987), FORTRAN, pp. 18, 20–23.
// https://archive.org/details/DTIC_ADA182110/page/n22/mode/1up
// Geometry from an independent transcription of SUN, MOON, ALTAZ and REFR.
// To reproduce it, select UT and SK=1. Record HA for each body before
// rounding, Z before lunar parallax, and elongation E. All angles below
// are in degrees (Z and E are converted from the listing's radians).
const prague = { lat: 50.0755, lon: 14.4378 }
const observations = [
  {
    utc: '1987-05-11T22:15:00Z', lat: 58, lon: -4, // Figure 3, p. 12
    sunAltitude: -10.307828, moonAltitude: 18.045518, moonGeocentricAltitude: 18.894167, elongation: 158.800555,
    display: { sun: '28\u00a0mlx', moon: '32\u00a0mlx', total: '60\u00a0mlx' },
  },
  {
    // Table A, VII, p. 15: 18:31 local mean time at 39.5° E is 15:53 UT.
    // The table prints whole lux. The faint lunar value comes from the equations.
    utc: '1988-08-13T15:53:00Z', lat: 21.3, lon: 39.5,
    sunAltitude: -0.1381308718, moonAltitude: 8.4314004030, moonGeocentricAltitude: 9.2637915966, elongation: 12.4764095955,
    display: { sun: '700\u00a0lx', moon: '0,0032\u00a0mlx', total: '700\u00a0lx' },
  },
  {
    utc: '2026-12-01T15:47:00Z', ...prague,
    sunAltitude: -6.891936, moonAltitude: -32.587299, moonGeocentricAltitude: -31.779724, elongation: 85.070928,
    display: { total: '1,1\u00a0lx' },
  },
  {
    utc: '2026-12-01T15:48:00Z', ...prague,
    sunAltitude: -7.036216, moonAltitude: -32.662527, moonGeocentricAltitude: -31.855615, elongation: 85.062308,
    display: { total: '980\u00a0mlx' },
  },
  {
    utc: '2026-12-01T16:45:00Z', ...prague,
    sunAltitude: -15.580895, moonAltitude: -35.809820, moonGeocentricAltitude: -35.031929, elongation: 84.571280,
    display: { sun: '0,089\u00a0mlx', total: '0,59\u00a0mlx' },
  },
  {
    utc: '2026-12-01T23:59:00Z', ...prague,
    sunAltitude: -58.852266, moonAltitude: 4.931154, moonGeocentricAltitude: 5.709480, elongation: 80.852091,
    display: { moon: '0,61\u00a0mlx', total: '1,1\u00a0mlx' },
  },
]

const degreesPerRadian = 57.29577951

// ATMOS (pp. 22–23), evaluated at the apparent altitude returned by REFR.
function transmission(altitude) {
  const h = altitude / degreesPerRadian
  const x = 753.66156
  const s = Math.asin(x * Math.cos(h) / (x + 1))
  const airMass = x * (Math.cos(s) - Math.sin(h)) + Math.cos(s)
  const direct = Math.exp(-0.21 * airMass) * Math.sin(h)
  const scattered = 0.0289 * Math.exp(-0.042 * airMass) * (1 + (altitude + 90) * Math.sin(h) / degreesPerRadian)
  return direct + scattered
}

// The listing computes IS, IL and their sum with the night background in lux.
function referenceLux({ sunAltitude, moonAltitude, moonGeocentricAltitude, elongation }) {
  const e = elongation / degreesPerRadian
  const z = moonGeocentricAltitude / degreesPerRadian
  const phase = 0.892 * Math.exp(-3.343 / Math.tan(e / 2) ** 0.632) + 0.0344 * (Math.sin(e) - e * Math.cos(e))
  const sun = 133775 * transmission(sunAltitude)
  const moon = 0.418 * phase * transmission(moonAltitude) / (1 - 0.005 * Math.cos(e) - 0.03 * Math.sin(z))
  return { sun, moon, total: sun + moon + 0.0005 }
}

for (const observation of observations) {
  test(`USNO clear sky at ${observation.utc} (${observation.lat}°, ${observation.lon}°)`, () => {
    const light = getClearSkyIlluminance(new Date(observation.utc), observation.lat, observation.lon)
    for (const [source, lux] of Object.entries(referenceLux(observation))) {
      // F11.4 in the published program resolves 0.0001 lx, i.e. 0.1 mlx.
      assert.equal((light[source] / 1000).toFixed(4), lux.toFixed(4), source + ' in lux')
    }
    for (const [source, expected] of Object.entries(observation.display)) {
      assert.equal(formatIlluminance(light[source]), expected, source + ' display')
    }
  })
}
