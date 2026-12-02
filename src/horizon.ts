import { getPosition } from 'suncalc'

// SunCalc's sunrise threshold is −0.833° geometric. Below the horizon its
// apparent altitude includes a constant 0.48396° of atmospheric refraction.
const apparentSunriseAltitude = -0.833 + 0.48396

export function isSunUp(time: number, latitude: number, longitude: number): boolean {
  return getPosition(new Date(time), latitude, longitude).altitude >= apparentSunriseAltitude
}
