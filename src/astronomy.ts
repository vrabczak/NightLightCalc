import * as SunCalc from 'suncalc'
import { getIlluminanceFromPositions, type CloudCover, type Illuminance } from './illuminance'

const DAY_MS = 86_400_000

export interface Position {
  /** Degrees clockwise from geographical north. */
  azimuth: number
  /** Degrees above the horizon. */
  elevation: number
}

export interface Sky {
  illuminance: Illuminance
  sun: Position
  moon: Position & {
    /** Fraction of one lunation, from new moon (0) through full moon (0.5). */
    phase: number
    phaseName: string
    /** Percentage of the visible lunar disc illuminated by the Sun. */
    illumination: number
    /** Earth–Moon distance in kilometres. */
    distance: number
  }
}

export type DayEvents = Record<'dawn' | 'sunrise' | 'solarNoon' | 'sunset' | 'dusk' | 'moonrise' | 'moonset', Date | null>

function moonPhaseName(phase: number): string {
  // Give the principal phases a short window so their names can be observed
  // even when a slider step does not coincide with the instant of the phase.
  if (phase <= 0.03 || phase >= 0.97) return 'Nov'
  if (phase < 0.23) return 'Dorůstající srpek'
  if (phase <= 0.27) return 'První čtvrť'
  if (phase < 0.47) return 'Dorůstající Měsíc'
  if (phase <= 0.53) return 'Úplněk'
  if (phase < 0.73) return 'Ubývající Měsíc'
  if (phase <= 0.77) return 'Poslední čtvrť'
  return 'Ubývající srpek'
}

export function getSky(
  date: Date, latitude: number, longitude: number, cloudCover: CloudCover = 'SKC', artificialSkyglowMlx = 0,
): Sky {
  const sun = SunCalc.getPosition(date, latitude, longitude)
  const moon = SunCalc.getMoonPosition(date, latitude, longitude)
  const light = SunCalc.getMoonIllumination(date)

  return {
    illuminance: getIlluminanceFromPositions(sun, moon, light.fraction, cloudCover, artificialSkyglowMlx),
    sun: { azimuth: sun.azimuth, elevation: sun.altitude },
    moon: {
      azimuth: moon.azimuth,
      elevation: moon.altitude,
      phase: light.phase,
      phaseName: moonPhaseName(light.phase),
      illumination: light.fraction * 100,
      distance: moon.distance,
    },
  }
}

export function getDayEvents(date: Date, latitude: number, longitude: number): DayEvents {
  const midnight = new Date(date)
  const start = midnight.setUTCHours(0, 0, 0, 0)
  const end = start + DAY_MS
  function onSelectedDay(event?: Date | null): Date | null {
    if (!event) return null
    const time = event.getTime()
    return time >= start && time < end ? event : null
  }

  const solar = SunCalc.getTimes(midnight, latitude, longitude, 0, 0)
  const lunar = SunCalc.getMoonTimes(midnight, latitude, longitude, 0)
  const events: DayEvents = {
    dawn: solar.dawn, sunrise: solar.sunrise, solarNoon: onSelectedDay(solar.solarNoon),
    sunset: solar.sunset, dusk: solar.dusk,
    moonrise: onSelectedDay(lunar.rise),
    moonset: onSelectedDay(lunar.set),
  }
  // A crossing computed at the very end of yesterday can round to exactly
  // 00:00:00.000 UTC today in the JavaScript Date representation.
  if (!events.moonrise || !events.moonset) {
    const previous = SunCalc.getMoonTimes(new Date(start - DAY_MS), latitude, longitude, 0)
    events.moonrise ??= onSelectedDay(previous.rise)
    events.moonset ??= onSelectedDay(previous.set)
  }

  return events
}
