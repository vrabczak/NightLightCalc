import type { GpxRoute } from './gpx.ts'

const rad = Math.PI / 180
const earthRadiusNm = 6_371_000 / 1852
const hour = 3_600_000

type Position = { lat: number; lng: number }
export type FlightPoint = Position & { name: string; distanceNm: number; elapsedMs: number }
export type FlightPlan = {
  points: (FlightPoint & { delayMs: number })[]
  usesSpeed: boolean
  date?: string
  time?: string
}

function distanceNm(a: Position, b: Position) {
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2
  return 2 * earthRadiusNm * Math.asin(Math.min(1, Math.sqrt(h)))
}

// Standard GPX timestamps bracket any untimed points between them. Outside
// those intervals, Leaflet4Flight puts the GS on the *destination* of each leg.
export function planFlight({ points: source, date, eta }: GpxRoute, speedKt: number): FlightPlan {
  const points: FlightPlan['points'] = []
  let distance = 0, elapsed = 0, usesSpeed = false
  let firstTime: number | undefined
  let anchor = -1
  const lastTimed = source.reduce((last, point, i) => point.time === undefined ? last : i, -1)
  for (const [i, point] of source.entries()) {
    if (i > 0) {
      const previous = source[i - 1]
      const leg = distanceNm(previous, point)
      distance += leg
      if (anchor < 0 || i > lastTimed) {
        const speed = point.speedKt ?? speedKt
        if (!Number.isFinite(speed) || speed <= 0) throw new Error('Zadejte kladnou rychlost v uzlech.')
        if (point.speedKt === undefined && leg > 0) usesSpeed = true
        elapsed += hour * (previous.delayHours + leg / speed)
      }
    }
    const { lat, lng, name, time } = point
    points.push({ lat, lng, name, distanceNm: distance, elapsedMs: elapsed, delayMs: point.delayHours * hour })
    if (time === undefined) continue
    if (anchor < 0) firstTime = time - elapsed
    else {
      const duration = time - source[anchor].time!
      const start = points[anchor]
      const length = distance - start.distanceNm
      if (duration < 0 || (duration === 0 && length > 0)) throw new Error('Časy bodů v GPX nejdou po sobě.')
      for (let j = anchor + 1; j < i; j++) {
        const fraction = length ? (points[j].distanceNm - start.distanceNm) / length : 0
        points[j].elapsedMs = start.elapsedMs + fraction * duration
      }
      elapsed = start.elapsedMs + duration
      points[i].elapsedMs = elapsed
    }
    anchor = i
  }
  if (distance < 1e-9) throw new Error('Trať musí obsahovat alespoň dvě různá místa.')
  if (!Number.isFinite(elapsed) || elapsed > 8.64e15) throw new Error('Neplatná doba letu v GPX.')

  // Keep the flight date and the clock separate. Older exports lack a date.
  if (eta) {
    const takeoff = (eta.hours % 24) * hour - points[eta.index].elapsedMs % (24 * hour)
    const clock = new Date(Math.round(takeoff / 1000) * 1000).toISOString().slice(11, 19)
    return { points, usesSpeed, date, time: clock }
  }
  if (firstTime !== undefined) {
    const utc = new Date(firstTime).toISOString()
    return { points, usesSpeed, date: utc.slice(0, 10), time: utc.slice(11, 19) }
  }
  return { points, usesSpeed, date }
}

// Follow the shorter great-circle arc, including legs crossing ±180°.
function between(a: FlightPoint, b: FlightPoint, distance: number): FlightPoint {
  const length = b.distanceNm - a.distanceNm
  const fraction = (distance - a.distanceNm) / length
  const angle = length / earthRadiusNm
  const u = Math.sin((1 - fraction) * angle), v = Math.sin(fraction * angle)
  const x = u * Math.cos(a.lat * rad) * Math.cos(a.lng * rad) + v * Math.cos(b.lat * rad) * Math.cos(b.lng * rad)
  const y = u * Math.cos(a.lat * rad) * Math.sin(a.lng * rad) + v * Math.cos(b.lat * rad) * Math.sin(b.lng * rad)
  const z = u * Math.sin(a.lat * rad) + v * Math.sin(b.lat * rad)
  return {
    lat: Math.atan2(z, Math.hypot(x, y)) / rad,
    lng: Math.atan2(y, x) / rad,
    name: '', distanceNm: distance, elapsedMs: a.elapsedMs + fraction * (b.elapsedMs - a.elapsedMs),
  }
}

// Include the exact turnpoints as well as a regular distance grid. A delay
// contributes time at the same distance, before the next leg starts.
export function sampleFlight(plan: FlightPlan, steps = 600): FlightPoint[] {
  const { points } = plan
  const length = points.at(-1)!.distanceNm
  const samples: FlightPoint[] = [points[0]]
  let grid = 1
  for (let i = 1; i < points.length; i++) {
    let a = points[i - 1]
    const b = points[i]
    const delay = a.delayMs
    if (delay > 0 && a.elapsedMs + delay <= b.elapsedMs) {
      a = { ...a, elapsedMs: a.elapsedMs + delay, name: '' }
      samples.push(a)
    }
    while (grid < steps && length * grid / steps < b.distanceNm) {
      const distance = length * grid++ / steps
      if (distance > a.distanceNm) samples.push(between(a, b, distance))
    }
    if (b.name || i === points.length - 1) samples.push(b)
  }
  return samples
}
