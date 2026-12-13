import { diffuseNlx, stellarNlx } from './sky-map.ts'
import { horizontalWeight } from './sky-transmission.ts'
import { zodiacalLightMlx } from './zodiacal-light.ts'

const RAD = Math.PI / 180
const J2000 = Date.UTC(2000, 0, 1, 12)

// Each cell already includes its solid angle. The zenith moves through
// this fixed equatorial grid as Earth rotates.
const cells = stellarNlx.flatMap((row, i) => {
  const dec = Math.PI * ((i + 0.5) / stellarNlx.length - 0.5)
  return row.map((stars, j) => {
    const ra = 2 * Math.PI * (j + 0.5) / row.length
    return {
      x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec),
      stars: stars * 1e-6, diffuse: diffuseNlx[i][j] * 1e-6,
    }
  })
})

// The airglow layer and extragalactic background are rotationally symmetric.
// Integrate once over rings of equal solid angle dΩ = 2π d(sin altitude).
// Masana et al. (2021), Eq. 19 and Table 4. https://arxiv.org/pdf/2101.01500
function uniformBackgroundMlx() {
  const radiusRatio = 6378 / (6378 + 87)
  const layerZenithMcd = 0.15 // representative airglow, not a local measurement
  const extragalacticMcd = 0.8 * 683e-6 // approximate V-band nW/m²/sr to mcd/m²
  const rings = 128
  let total = 0
  for (let i = 0; i < rings; i++) {
    const sine = (i + 0.5) / rings
    const vanRhijn = 1 / Math.sqrt(1 - radiusRatio ** 2 * (1 - sine ** 2))
    total += (layerZenithMcd * vanRhijn + extragalacticMcd) * horizontalWeight(sine)
  }
  return total * 2 * Math.PI / rings
}

const uniformMlx = uniformBackgroundMlx()

/** Natural clear-sky background in mlx, excluding the Sun, Moon and artificial light. */
export function getNightBackground(date: Date, latitude: number, longitude: number) {
  const days = (date.getTime() - J2000) / 86_400_000
  // Local mean sidereal time, east-positive longitude (Meeus 12.4, as in SunCalc).
  const sidereal = ((280.46061837 + 360.98564736629 * days + longitude) % 360) * RAD
  const lat = latitude * RAD
  const x = Math.cos(lat) * Math.cos(sidereal)
  const y = Math.cos(lat) * Math.sin(sidereal)
  const z = Math.sin(lat)
  let stars = 0, diffuse = 0
  for (const cell of cells) {
    // The dot product with the zenith is the sine of the cell's altitude.
    const weight = horizontalWeight(x * cell.x + y * cell.y + z * cell.z)
    stars += cell.stars * weight
    diffuse += cell.diffuse * weight
  }
  return { stars, otherBackground: diffuse + zodiacalLightMlx(days, sidereal, lat) + uniformMlx }
}
