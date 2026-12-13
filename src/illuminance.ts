import { getMoonIllumination, getMoonPosition, getPosition, type MoonPosition, type Position } from 'suncalc'
import { cloudCoverOktas, getCloudEffect, type CloudCover, type CloudLayer } from './cloud-skyglow.ts'
import { getNightBackground } from './night-background.ts'

// Horizontal illuminance at sea level. Photometry from USNO Circular 171,
// Janiczek & DeYoung (1987), pp. 20–23 and Appendix B. Angles below are in radians.
const RAD = Math.PI / 180
const EARTH_RADIUS_KM = 6378.14 // same spherical observer as SunCalc
const SUN_DISTANCE_KM = 149598000 // Earth–Sun distance used in SunCalc's lunar phase
const MILLILUX_PER_LUX = 1000
// USNO's 0.50 mlx includes 0.14 mlx of starlight (Bouma, 1940, p. 297).
const usnoBackground = { stars: 0.14, otherBackground: 0.36 }
// The reference zenith luminance for Lorenz's index (22 mag/arcsec²), in mcd/m².
const NATURAL_ZENITH_MCD_M2 = 0.172

export { cloudCoverOktas, type CloudCover }
export type IlluminanceModel = 'pessimistic' | 'optimistic'

export interface Illuminance {
  /** All components and the total are in millilux. */
  sun: number
  moon: number
  stars: number
  otherBackground: number
  artificialSkyglow: number
  total: number
}

/** Clear-sky approximation for an open horizon, Jechow et al. (2020), §3.4. */
export function lorenzSkyglowMlx(lightPollutionIndex: number): number {
  const artificialZenithMcdM2 = lightPollutionIndex * NATURAL_ZENITH_MCD_M2
  return 2 * Math.PI * artificialZenithMcdM2
}

function apparentAltitude(altitude: number): number {
  const degrees = altitude / RAD
  if (degrees < -5 / 6) return altitude
  const refraction = RAD / (60 * Math.tan((degrees + 8.6 / (degrees + 4.42)) * RAD))
  return altitude + refraction
}

// SunCalc 2 returns apparent altitudes, holding refraction constant below
// the horizon. Recover the geometric altitude before applying the circular's
// refraction convention, especially for the Sun during twilight.
function sunCalcRefraction(geometric: number): number {
  const h = Math.max(0, geometric)
  return 0.0002967 / Math.tan(h + 0.00312536 / (h + 0.08901179))
}

const horizonRefraction = sunCalcRefraction(0)

function geometricAltitude(apparentDegrees: number): number {
  const apparent = apparentDegrees * RAD
  if (apparent <= horizonRefraction) return apparent - horizonRefraction
  let geometric = apparent
  for (let iteration = 0; iteration < 8; iteration++) {
    const updated = apparent - sunCalcRefraction(geometric)
    if (Math.abs(updated - geometric) < 1e-11) return updated
    geometric = updated
  }
  return geometric
}

function horizontalTransmission(altitude: number): number {
  const sine = Math.sin(altitude)
  const radiusRatio = 753.66156
  const pathSine = radiusRatio * Math.cos(altitude) / (radiusRatio + 1)
  const airMass = (radiusRatio + 1) * Math.sqrt(1 - pathSine ** 2) - radiusRatio * sine
  // The combined empirical fit extends through twilight for both bodies.
  const direct = Math.exp(-0.21 * airMass) * sine
  const diffuse = 0.0289 * Math.exp(-0.042 * airMass) * (1 + (altitude + Math.PI / 2) * sine)
  return direct + diffuse
}

/** SunCalc's apparent altitudes in degrees, geocentric lunar distance in km, and illuminated fraction. */
export function getIlluminanceFromPositions(
  sun: Pick<Position, 'altitude'>, moon: Pick<MoonPosition, 'altitude' | 'distance'>, illuminatedFraction: number,
  cloudCover: CloudCover = 'SKC', artificialSkyglowMlx = 0, background = usnoBackground,
): Illuminance {
  const sunAltitude = geometricAltitude(sun.altitude)
  const moonAltitude = geometricAltitude(moon.altitude) // already topocentric
  // The circular uses geocentric elongation E, the angle at Earth. SunCalc's
  // illuminated fraction gives the angle at the Moon, so solve the triangle.
  const phaseAngle = Math.acos(Math.max(-1, Math.min(1, 2 * illuminatedFraction - 1)))
  const solarAngle = Math.asin(moon.distance / SUN_DISTANCE_KM * Math.sin(phaseAngle))
  const elongation = Math.max(0, Math.PI - phaseAngle - solarAngle)
  const phaseFactor = 0.892 * Math.exp(-3.343 / Math.tan(elongation / 2) ** 0.632)
    + 0.0344 * (Math.sin(elongation) - elongation * Math.cos(elongation))
  // Recover Z from SunCalc's parallax relation h = Z - asin((R/d) cos Z).
  // Z enters the original distance factor; atmospheric transmission uses h.
  const geocentricMoonAltitude = Math.atan2(
    Math.sin(moonAltitude) + EARTH_RADIUS_KM / moon.distance, Math.cos(moonAltitude),
  )
  const distanceFactor = 1 - 0.005 * Math.cos(elongation) - 0.03 * Math.sin(geocentricMoonAltitude)

  // Estimate mean transmission from the uncovered fraction (USNO SK=1) and
  // the fraction behind average clouds (SK=3). METAR gives coverage only.
  const covered = cloudCoverOktas[cloudCover] / 8
  const transmission = (1 - covered) + covered / 3
  const solarMlx = 133775 * MILLILUX_PER_LUX * horizontalTransmission(apparentAltitude(sunAltitude)) * transmission
  const lunarMlx = 0.418 * MILLILUX_PER_LUX * phaseFactor / distanceFactor
    * horizontalTransmission(apparentAltitude(moonAltitude)) * transmission
  const stars = background.stars * transmission
  const otherBackground = background.otherBackground * transmission
  return {
    sun: solarMlx,
    moon: lunarMlx,
    stars,
    otherBackground,
    artificialSkyglow: artificialSkyglowMlx,
    total: solarMlx + lunarMlx + (stars + otherBackground) + artificialSkyglowMlx,
  }
}

/** Use the same positions and background for the map, table and chart. */
export function getSkyPhotometry(
  date: Date, latitude: number, longitude: number, cloudCover: CloudCover, clearSkyglowMlx: number,
  model: IlluminanceModel, layer?: CloudLayer,
) {
  const sun = getPosition(date, latitude, longitude)
  const moon = getMoonPosition(date, latitude, longitude)
  const light = getMoonIllumination(date)
  const background = model === 'optimistic' ? getNightBackground(date, latitude, longitude) : usnoBackground
  const artificialSkyglowMlx = model === 'optimistic'
    ? clearSkyglowMlx * getCloudEffect(cloudCover, layer).factor
    : clearSkyglowMlx
  const illuminance = getIlluminanceFromPositions(sun, moon, light.fraction, cloudCover, artificialSkyglowMlx, background)
  return { sun, moon, light, illuminance }
}

/** Latitude and east-positive longitude are supplied in degrees by the map. */
export function getIlluminance(
  date: Date, latitude: number, longitude: number, cloudCover: CloudCover = 'SKC', clearSkyglowMlx = 0,
  model: IlluminanceModel = 'pessimistic', layer?: CloudLayer,
): Illuminance {
  return getSkyPhotometry(date, latitude, longitude, cloudCover, clearSkyglowMlx, model, layer).illuminance
}

export function getClearSkyIlluminance(date: Date, latitude: number, longitude: number): Illuminance {
  return getIlluminance(date, latitude, longitude, 'SKC')
}
