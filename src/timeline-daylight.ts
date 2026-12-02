import SunCalc from 'suncalc'

const dayMs = 86_400_000
const sunriseAltitude = -0.833 * Math.PI / 180

interface DaylightSegment {
  start: number
  end: number
  daylight: boolean
}

export function getDaylightSegments(start: number, end: number, lat: number, lng: number): DaylightSegment[] {
  if (end <= start) return []

  // SunCalc groups crossings by solar transit. Include neighbouring transits
  // because their sunrise or sunset can fall inside the requested UTC window.
  const crossings: { time: number, daylight: boolean }[] = []
  for (let time = start - dayMs; time <= end + dayMs; time += dayMs) {
    const times = SunCalc.getTimes(new Date(time), lat, lng)
    const sunrise = times.sunrise.getTime()
    const sunset = times.sunset.getTime()
    if (sunrise >= start && sunrise < end) crossings.push({ time: sunrise, daylight: true })
    if (sunset >= start && sunset < end) crossings.push({ time: sunset, daylight: false })
  }
  crossings.sort((a, b) => a.time - b.time)

  // With no crossing in the window, the Sun's altitude distinguishes a
  // continuously sunlit interval from a dark one, including at the poles.
  let daylight = crossings.length
    ? !crossings[0].daylight
    : SunCalc.getPosition(new Date((start + end) / 2), lat, lng).altitude >= sunriseAltitude
  const segments: DaylightSegment[] = []
  let from = start
  for (const crossing of crossings) {
    if (daylight === crossing.daylight) continue
    if (crossing.time > from) segments.push({ start: from, end: crossing.time, daylight })
    from = crossing.time
    daylight = crossing.daylight
  }
  segments.push({ start: from, end, daylight })
  return segments
}
