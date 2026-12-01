import SunCalc from 'suncalc'
import { getDayEvents, type DayEvents } from './astronomy'

const DAY = 86_400_000
const SOLAR_YEAR = 366 * DAY
const SUNSET_ALTITUDE = -0.833 * Math.PI / 180

export interface ObservationNight {
  sunset: number
  sunrise: number
}

/** At night select the ongoing night. By day select the next sunset within
 * the next 24 h. Look up to a year for the actual
 * endpoints of a polar night. */
export function getObservationNight(selected: Date, latitude: number, longitude: number): ObservationNight | null {
  const time = selected.getTime()
  const days = new Map<number, DayEvents>()

  function crossing(event: 'sunset' | 'sunrise' | 'solarNoon', from: number, to: number): number | null {
    const step = from <= to ? DAY : -DAY
    const first = Math.floor(from / DAY) * DAY
    const last = Math.floor(to / DAY) * DAY
    for (let day = first; step > 0 ? day <= last : day >= last; day += step) {
      let events = days.get(day)
      if (!events) {
        events = getDayEvents(new Date(day), latitude, longitude)
        days.set(day, events)
      }
      const stamp = events[event]?.getTime()
      if (stamp !== undefined && stamp >= Math.min(from, to) && stamp <= Math.max(from, to)) return stamp
    }
    return null
  }

  const sunIsDown = (at: number) => SunCalc.getPosition(new Date(at), latitude, longitude).altitude < SUNSET_ALTITUDE
  const lastSet = crossing('sunset', time, time - DAY)
  const lastRise = crossing('sunrise', time, time - DAY)
  const nextSet = crossing('sunset', time + 1, time + DAY)
  const nextRise = crossing('sunrise', time + 1, time + DAY)

  // Use actual event times, including the exact sunset. Near a polar
  // transition the daily events can be absent or consecutive events of the
  // same kind. The altitude at the selected time then distinguishes day from night.
  const previous = Math.max(lastSet ?? -Infinity, lastRise ?? -Infinity)
  const next = Math.min(nextSet ?? Infinity, nextRise ?? Infinity)
  let isNight: boolean
  if (previous === time) isNight = lastSet === time
  else if (previous === lastSet && next === nextRise) isNight = true
  else if (previous === lastRise && next === nextSet) isNight = false
  else isNight = sunIsDown(time)

  const sunset = isNight
    ? lastSet ?? crossing('sunset', time - DAY, time - SOLAR_YEAR)
    : nextSet
  if (sunset === null) return null
  const after = Math.max(time, sunset)
  const sunrise = nextRise !== null && nextRise > after ? nextRise : crossing('sunrise', after + 1, after + SOLAR_YEAR)
  if (sunrise === null) return null
  if (sunrise - sunset > DAY) {
    // At the onset of midnight sun the last reported sunset can have no
    // adjacent sunrise. Exclude such a gap when its central day is sunlit.
    const centralDay = (sunset + sunrise - DAY) / 2
    const noon = crossing('solarNoon', centralDay, sunrise)
    if (noon !== null && !sunIsDown(noon)) return null
  }
  return { sunset, sunrise }
}
