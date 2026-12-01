// Horizontal illuminance at sea level, USNO Circular 171,
// Janiczek & DeYoung (1987), pp. 20–23 and Appendix B. Angles are in radians.
const RAD = Math.PI / 180
const J2000 = Date.UTC(2000, 0, 1, 12)
const MILLILUX_PER_LUX = 1000
const NIGHT_BACKGROUND_MLX = 0.5
// Direct starlight from bright and faint stars, Bouma (1940), p. 297.
const STARLIGHT_MLX = 0.14
// The reference zenith luminance for Lorenz's index (22 mag/arcsec²), in mcd/m².
const NATURAL_ZENITH_MCD_M2 = 0.172

// Representative coverage in eighths of the sky for each METAR category.
export const cloudCoverOktas = { SKC: 0, FEW: 1.5, SCT: 3.5, BKN: 6, OVC: 8 } as const
export type CloudCover = keyof typeof cloudCoverOktas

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

function lunarCoordinates(days: number, solarAnomaly: number) {
  const anomaly = (134.96 + 13.06499 * days) * RAD
  const argumentOfLatitude = (93.27 + 13.22935 * days) * RAD
  const twiceElongation = (235.7 + 24.38150 * days) * RAD
  const sinAnomaly = Math.sin(anomaly), cosAnomaly = Math.cos(anomaly)
  const sinLatitude = Math.sin(argumentOfLatitude), cosLatitude = Math.cos(argumentOfLatitude)
  const sinDouble = Math.sin(twiceElongation), cosDouble = Math.cos(twiceElongation)
  return {
    longitude: RAD * (218.32 + 13.1764 * days
      + (6.29 - 1.27 * cosDouble + 0.43 * cosAnomaly) * sinAnomaly
      + (0.66 + 1.27 * cosAnomaly) * sinDouble - 0.19 * Math.sin(solarAnomaly) - 0.23 * sinLatitude * cosLatitude),
    latitude: RAD * ((5.13 - 0.17 * cosDouble) * sinLatitude + (0.56 * sinAnomaly + 0.17 * sinDouble) * cosLatitude),
  }
}

function geometricAltitude(eclipticLon: number, eclipticLat: number, observerLat: number, siderealTime: number) {
  // The circular's fixed sine and cosine of the obliquity of the ecliptic.
  const sinObliquity = 0.39715, cosObliquity = 0.91775
  const x = Math.cos(eclipticLat) * Math.cos(eclipticLon)
  const y = Math.cos(eclipticLat) * Math.sin(eclipticLon)
  const z = Math.sin(eclipticLat)
  const declination = Math.asin(sinObliquity * y + cosObliquity * z)
  const rightAscension = Math.atan2(cosObliquity * y - sinObliquity * z, x)
  const sine = Math.sin(observerLat) * Math.sin(declination)
    + Math.cos(observerLat) * Math.cos(declination) * Math.cos(siderealTime - rightAscension)
  return Math.asin(Math.max(-1, Math.min(1, sine)))
}

/** Latitude and east-positive longitude are supplied in degrees by the map. */
export function getIlluminance(
  date: Date, latitude: number, longitude: number, cloudCover: CloudCover = 'SKC', artificialSkyglowMlx = 0,
): Illuminance {
  const days = (date.getTime() - J2000) / 86_400_000
  const solarAnomaly = (357.5 + 0.98560 * days) * RAD
  const solarLongitude = (280.46 + 0.98565 * days + 1.91 * Math.sin(solarAnomaly)) * RAD
  const siderealTime = (280.46 + 360.98565 * days + longitude) * RAD
  const moon = lunarCoordinates(days, solarAnomaly)
  const sunAltitude = geometricAltitude(solarLongitude, 0, latitude * RAD, siderealTime)
  const moonAltitude = geometricAltitude(moon.longitude, moon.latitude, latitude * RAD, siderealTime)
  const cosElongation = Math.cos(moon.longitude - solarLongitude) * Math.cos(moon.latitude)
  const elongation = Math.acos(Math.max(-1, Math.min(1, cosElongation)))
  const phaseFactor = 0.892 * Math.exp(-3.343 / Math.tan(elongation / 2) ** 0.632)
    + 0.0344 * (Math.sin(elongation) - elongation * Math.cos(elongation))
  const distanceFactor = 1 - 0.005 * cosElongation - 0.03 * Math.sin(moonAltitude)
  const topocentricMoonAltitude = moonAltitude - 0.95 * RAD * Math.cos(moonAltitude)

  // Estimate mean transmission from the uncovered fraction (USNO SK=1) and
  // the fraction behind average clouds (SK=3). METAR gives coverage only.
  const covered = cloudCoverOktas[cloudCover] / 8
  const transmission = (1 - covered) + covered / 3
  const solarMlx = 133775 * MILLILUX_PER_LUX * horizontalTransmission(apparentAltitude(sunAltitude)) * transmission
  const lunarMlx = 0.418 * MILLILUX_PER_LUX * phaseFactor / distanceFactor
    * horizontalTransmission(apparentAltitude(topocentricMoonAltitude)) * transmission
  const stars = STARLIGHT_MLX * transmission
  const otherBackground = (NIGHT_BACKGROUND_MLX - STARLIGHT_MLX) * transmission
  return {
    sun: solarMlx,
    moon: lunarMlx,
    stars,
    otherBackground,
    artificialSkyglow: artificialSkyglowMlx,
    total: solarMlx + lunarMlx + (stars + otherBackground) + artificialSkyglowMlx,
  }
}

export function getClearSkyIlluminance(date: Date, latitude: number, longitude: number): Illuminance {
  return getIlluminance(date, latitude, longitude, 'SKC')
}
