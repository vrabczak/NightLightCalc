import assert from 'node:assert/strict'
import test from 'node:test'
import { getClearSkyIlluminance } from '../src/illuminance.ts'
import { formatIlluminance } from '../src/illuminance-display.ts'

// JPL Horizons observer tables, UTC, DE441: https://ssd.jpl.nasa.gov/horizons/
// Quantities 4 and 20 for Sun (10) and Moon (301) at the site, sea level,
// airless elevation in degrees and observer–Moon distance in AU. Quantity 23
// for the Moon seen from Earth's center gives geocentric solar elongation.
// These independent positions drive the USNO atmospheric and phase equations.
const prague = { lat: 50.0755, lon: 14.4378 }
const observations = [
  {
    utc: '1987-05-11T22:15:00Z', lat: 58, lon: -4, // Figure 3, p. 12
    sunAltitude: -10.283401636, moonAltitude: 17.954032474, moonDistanceAU: 0.00248945401161, elongation: 158.7297,
    display: { sun: '29\u00a0mlx', moon: '32\u00a0mlx', total: '61\u00a0mlx' },
  },
  {
    // Table A, VII, p. 15: 18:31 local mean time at 39.5° E is 15:53 UT.
    // The table prints whole lux. The faint lunar value comes from the equations.
    utc: '1988-08-13T15:53:00Z', lat: 21.3, lon: 39.5,
    sunAltitude: -0.710438772, moonAltitude: 8.397146744, moonDistanceAU: 0.00270791661628, elongation: 12.4432,
    display: { sun: '710\u00a0lx', moon: '0\u00a0mlx', total: '710\u00a0lx' },
  },
  {
    utc: '2026-12-01T15:47:00Z', ...prague,
    sunAltitude: -6.933661388, moonAltitude: -32.666935603, moonDistanceAU: 0.00256125982460, elongation: 85.0091,
    display: { total: '1,1\u00a0lx' },
  },
  {
    utc: '2026-12-01T15:48:00Z', ...prague,
    sunAltitude: -7.077946732, moonAltitude: -32.742180797, moonDistanceAU: 0.00256133059867, elongation: 85.0005,
    display: { total: '940\u00a0mlx' },
  },
  {
    utc: '2026-12-01T16:45:00Z', ...prague,
    sunAltitude: -15.622745214, moonAltitude: -35.889707205, moonDistanceAU: 0.00256460497929, elongation: 84.5116,
    display: { sun: '0,09\u00a0mlx', total: '0,59\u00a0mlx' },
  },
  {
    utc: '2026-12-01T23:59:00Z', ...prague,
    sunAltitude: -58.870048611, moonAltitude: 4.710497358, moonDistanceAU: 0.00254590435600, elongation: 80.8074,
    display: { moon: '0,60\u00a0mlx', total: '1,1\u00a0mlx' },
  },
]

const degreesPerRadian = 57.29577951

// ATMOS (pp. 22–23), evaluated at the apparent altitude returned by REFR.
function transmission(geometricAltitude) {
  const altitude = geometricAltitude < -5 / 6 ? geometricAltitude
    : geometricAltitude + 1 / (60 * Math.tan((geometricAltitude + 8.6 / (geometricAltitude + 4.42)) / degreesPerRadian))
  const h = altitude / degreesPerRadian
  const x = 753.66156
  const s = Math.asin(x * Math.cos(h) / (x + 1))
  const airMass = x * (Math.cos(s) - Math.sin(h)) + Math.cos(s)
  const direct = Math.exp(-0.21 * airMass) * Math.sin(h)
  const scattered = 0.0289 * Math.exp(-0.042 * airMass) * (1 + (altitude + 90) * Math.sin(h) / degreesPerRadian)
  return direct + scattered
}

function referenceLux({ sunAltitude, moonAltitude, moonDistanceAU, elongation }) {
  const e = elongation / degreesPerRadian
  const phase = 0.892 * Math.exp(-3.343 / Math.tan(e / 2) ** 0.632) + 0.0344 * (Math.sin(e) - e * Math.cos(e))
  const sun = 133775 * transmission(sunAltitude)
  const h = moonAltitude / degreesPerRadian
  const range = moonDistanceAU * 149597870.7
  const geocentricAltitude = Math.atan2(range * Math.sin(h) + 6378.14, range * Math.cos(h))
  const moon = 0.418 * phase * transmission(moonAltitude)
    / (1 - 0.005 * Math.cos(e) - 0.03 * Math.sin(geocentricAltitude))
  return { sun, moon, total: sun + moon + 0.0005 }
}

for (const observation of observations) {
  test(`clear sky against JPL geometry at ${observation.utc} (${observation.lat}°, ${observation.lon}°)`, () => {
    const light = getClearSkyIlluminance(new Date(observation.utc), observation.lat, observation.lon)
    for (const [source, lux] of Object.entries(referenceLux(observation))) {
      // Allow for SunCalc's approximate ephemerides, especially in twilight.
      // The absolute floor (0.00001 mlx) is far below the display resolution.
      const difference = Math.abs(light[source] / 1000 - lux)
      assert.ok(difference <= Math.max(1e-8, lux * 0.02), `${source}: ${light[source] / 1000} vs ${lux} lx`)
    }
    for (const [source, expected] of Object.entries(observation.display)) {
      assert.equal(formatIlluminance(light[source]), expected, source + ' display')
    }
  })
}
