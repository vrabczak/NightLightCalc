import * as SunCalc from 'suncalc'
import { getDayEvents, type DayEvents } from './astronomy'
import { isSunUp } from './horizon'

const DAY_MS = 86_400_000

export interface MoonlightPeriod {
  /** Percentage of the night covered by moonlight, weighted by illuminated fraction. */
  score: number
  nightMinutes: number
  moonUpMinutes: number
}

export interface MoonlightDay {
  date: Date
  morning: MoonlightPeriod | null
  evening: MoonlightPeriod | null
  /** Continuous darkness split at 12:00 UTC. */
  polarNight: boolean
}

type Interval = [start: number, end: number]

function moonAboveHorizon(start: number, end: number, events: DayEvents, latitude: number, longitude: number): Interval[] {
  const rise = events.moonrise?.getTime()
  const set = events.moonset?.getTime()
  if (rise !== undefined && set !== undefined && set < rise) return [[start, set], [rise, end]]
  if (rise === undefined && set === undefined) {
    const noon = new Date((start + end) / 2)
    // Upper-limb crossing criterion from SunCalc's getMoonTimes().
    const moon = SunCalc.getMoonPosition(noon, latitude, longitude)
    const semidiameter = 0.2725 * Math.asin(6378.14 / moon.distance) * 180 / Math.PI
    if (moon.altitude + semidiameter + 0.09 < 0) return []
  }
  return [[rise ?? start, set ?? end]]
}

function scorePeriod(start: number, end: number, visible: Interval[]): MoonlightPeriod | null {
  if (end <= start) return null
  let visibleTime = 0
  let weightedTime = 0
  for (const [rise, set] of visible) {
    const from = Math.max(start, rise)
    const to = Math.min(end, set)
    if (to <= from) continue
    const illumination = SunCalc.getMoonIllumination(new Date((from + to) / 2)).fraction
    visibleTime += to - from
    weightedTime += (to - from) * illumination
  }
  return {
    score: Math.round(100 * weightedTime / (end - start)),
    nightMinutes: (end - start) / 60_000,
    moonUpMinutes: visibleTime / 60_000,
  }
}

function getMoonlightDay(date: Date, latitude: number, longitude: number): MoonlightDay {
  const start = date.getTime()
  const end = start + DAY_MS
  const noon = start + DAY_MS / 2
  const events = getDayEvents(date, latitude, longitude)
  const visible = moonAboveHorizon(start, end, events, latitude, longitude)
  const sunrise = events.sunrise?.getTime()
  const sunset = events.sunset?.getTime()
  if (sunrise === undefined && sunset === undefined) {
    const polarNight = !isSunUp(noon, latitude, longitude)
    return {
      date, polarNight,
      morning: polarNight ? scorePeriod(start, noon, visible) : null,
      evening: polarNight ? scorePeriod(noon, end, visible) : null,
    }
  }
  // When sunset precedes sunrise within a UTC date, both requested windows
  // contain the same night. Exclude the daylight at both ends.
  const enclosedNight = sunrise !== undefined && sunset !== undefined && sunset < sunrise
  return {
    date, polarNight: false,
    morning: sunrise === undefined ? null : scorePeriod(enclosedNight ? sunset : start, sunrise, visible),
    evening: sunset === undefined ? null : scorePeriod(sunset, enclosedNight ? sunrise : end, visible),
  }
}

export function getMoonlightMonth(date: Date, latitude: number, longitude: number): MoonlightDay[] {
  const first = new Date(date)
  first.setUTCDate(1)
  first.setUTCHours(0, 0, 0, 0)
  const next = new Date(first)
  next.setUTCMonth(next.getUTCMonth() + 1)

  const days: MoonlightDay[] = []
  for (let time = first.getTime(); time < next.getTime(); time += DAY_MS) {
    days.push(getMoonlightDay(new Date(time), latitude, longitude))
  }
  return days
}
