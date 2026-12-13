import { horizontalWeight } from './sky-transmission.ts'

const RAD = Math.PI / 180
const POLAR_SINE = Math.sin(60 * RAD)
// A unit S10 is one V = 10 solar-type star per square degree. Approximate
// photopic conversion at V = 0 (Crumey, https://arxiv.org/pdf/1405.4209#page=3).
const MCD_PER_S10 = 0.00254 * 1e-4 / RAD ** 2

// Leinert et al. (1998), Table 16, https://doi.org/10.1051/aas:1998105
// Mean S10 in 10° cells of |ecliptic latitude| (rows) and |longitude
// relative to the Sun| (columns). Area-weighted from 1° midpoints using
// bilinear interpolation of log brightness and 60 S10 at the pole.
// For missing entries within 15° of the Sun hold the nearest tabulated
// latitude at that longitude. This region sets before astronomical night.
const brightness = [
  [2659, 4398, 2259, 1026, 584, 405, 304, 245, 208, 182, 163, 150, 141, 138, 137, 140, 149, 160],
  [2051, 1595,  911,  544, 356, 265, 212, 180, 161, 146, 134, 126, 120, 117, 117, 121, 129, 136],
  [ 773,  610,  439,  318, 235, 185, 154, 135, 122, 112, 105, 100,  97,  96,  98, 103, 110, 114],
  [ 374,  324,  264,  214, 172, 142, 122, 109, 100,  92,  87,  83,  81,  81,  84,  88,  94,  96],
  [ 219,  202,  177,  153, 132, 114, 101,  92,  85,  80,  76,  72,  71,  71,  74,  77,  81,  82],
  [ 144,  138,  126,  114, 103,  93,  85,  79,  74,  70,  68,  65,  63,  64,  65,  67,  69,  70],
  [ 103,  101,   96,   90,  84,  79,  74,  70,  67,  64,  63,  60,  59,  59,  60,  61,  61,  62],
  [  80,   80,   77,   74,  71,  69,  67,  65,  63,  62,  60,  59,  58,  58,  57,  57,  57,  57],
  [  67,   67,   67,   65,  64,  63,  63,  62,  61,  61,  60,  59,  59,  59,  58,  58,  58,  58],
]

// Precompute the four symmetric quadrants in the Sun-relative ecliptic frame.
const cells = brightness.flatMap((row, i) => {
  const step = 10 * RAD
  const beta = (i + 0.5) * step
  const solidAngle = step * (Math.sin((i + 1) * step) - Math.sin(i * step))
  return row.flatMap((s10, j) => {
    const lambda = (j + 0.5) * step
    const x = Math.cos(beta) * Math.cos(lambda)
    const y = Math.cos(beta) * Math.sin(lambda)
    const z = Math.sin(beta)
    const mlx = s10 * MCD_PER_S10 * solidAngle
    return [
      { x, y, z, mlx }, { x, y: -y, z, mlx },
      { x, y, z: -z, mlx }, { x, y: -y, z: -z, mlx },
    ]
  })
})

/** Clear-sky horizontal illuminance. Local sidereal time and latitude in radians. */
export function zodiacalLightMlx(daysSinceJ2000: number, siderealTime: number, latitude: number): number {
  // Solar orbit and obliquity from https://aa.usno.navy.mil/faq/sun_approx
  const anomaly = (357.529 + 0.98560028 * daysSinceJ2000) * RAD
  const sun = (280.459 + 0.98564736 * daysSinceJ2000
    + 1.915 * Math.sin(anomaly) + 0.020 * Math.sin(2 * anomaly)) * RAD
  const distanceAu = 1.00014 - 0.01671 * Math.cos(anomaly) - 0.00014 * Math.cos(2 * anomaly)
  const tilt = (23.439 - 0.00000036 * daysSinceJ2000) * RAD

  // Rotate the observer's zenith from equatorial into the grid's frame.
  const equatorialX = Math.cos(latitude) * Math.cos(siderealTime)
  const equatorialY = Math.cos(latitude) * Math.sin(siderealTime)
  const equatorialZ = Math.sin(latitude)
  const eclipticY = equatorialY * Math.cos(tilt) + equatorialZ * Math.sin(tilt)
  const x = equatorialX * Math.cos(sun) + eclipticY * Math.sin(sun)
  const y = eclipticY * Math.cos(sun) - equatorialX * Math.sin(sun)
  const z = equatorialZ * Math.cos(tilt) - equatorialY * Math.sin(tilt)

  // Distance and seasonal correction for |β| ≥ 60°, Masana et al. §5.4
  // https://arxiv.org/pdf/2101.01500#page=7
  const polarFactor = 1 + 0.1 * Math.sin(sun + Math.PI - 96 * RAD)
  let total = 0
  for (const cell of cells) {
    const sine = x * cell.x + y * cell.y + z * cell.z
    if (sine <= 0) continue
    const seasonal = Math.abs(cell.z) >= POLAR_SINE ? polarFactor : 1
    total += cell.mlx * horizontalWeight(sine) * seasonal
  }
  return total * distanceAu ** -2.3
}
