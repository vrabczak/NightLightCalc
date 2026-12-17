import type { GpxRoute } from './gpx.ts'

const rad = Math.PI / 180
const earthRadiusNm = 6_371_000 / 1852
const hour = 3_600_000

type Position = { lat: number; lng: number }
export type FlightPoint = Position & { name: string; distanceNm: number; elapsedMs: number }
type PlannedPoint = FlightPoint & { delayMs: number; mapLng: number }
export type FlightPlan = {
  points: PlannedPoint[]
  usesSpeed: boolean
  date?: string
  time?: string
}

// Keep the line and aircraft in the same Leaflet world across the date line.
const unwrap = (lng: number, near: number) => lng + 360 * Math.round((near - lng) / 360)

function distanceNm(a: Position, b: Position) {
  const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2
  const distance = 2 * earthRadiusNm * Math.asin(Math.min(1, Math.sqrt(h)))
  return distance < 1e-9 ? 0 : distance // Includes equivalent longitudes at ±180°.
}

// Standard GPX timestamps bracket any untimed points between them. Outside
// those intervals, Leaflet4Flight puts the GS on the *destination* of each leg.
export function planFlight({ points: source, date, eta }: GpxRoute, speedKt: number): FlightPlan {
  const points: PlannedPoint[] = []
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
    const mapLng = i ? unwrap(lng, points[i - 1].mapLng) : lng
    points.push({ lat, lng, mapLng, name, distanceNm: distance, elapsedMs: elapsed, delayMs: point.delayHours * hour })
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

/** Keep every GPX vertex and subdivide long arcs, bounding additional points on large tracks. */
export function flightPath({ points }: FlightPlan): Position[] {
  const stride = Math.max(10, points.at(-1)!.distanceNm / 50_000)
  const path = [{ lat: points[0].lat, lng: points[0].mapLng }]
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i]
    const length = b.distanceNm - a.distanceNm
    const count = Math.ceil(length / stride)
    for (let j = 1; j < count; j++) {
      const { lat, lng } = between(a, b, a.distanceNm + length * j / count)
      path.push({ lat, lng: unwrap(lng, a.mapLng) })
    }
    path.push({ lat: b.lat, lng: b.mapLng })
  }
  return path
}

function departureMs(a: PlannedPoint, b: PlannedPoint) {
  const afterHold = a.elapsedMs + a.delayMs
  return afterHold <= b.elapsedMs ? afterHold : a.elapsedMs
}

function bearingTo(a: Position, b: Position) {
  const delta = (b.lng - a.lng) % 360 * rad
  const east = Math.sin(delta) * Math.cos(b.lat * rad)
  const north = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) -
    Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos(delta)
  return Math.atan2(east, north) / rad
}

/** Unwrapped longitude and course clockwise from true north at the given time since takeoff. */
export function flightPosition({ points }: FlightPlan, elapsedMs: number) {
  function first(match: (point: FlightPoint) => boolean) {
    let low = 0, high = points.length
    while (low < high) {
      const mid = Math.floor((low + high) / 2)
      if (match(points[mid])) high = mid
      else low = mid + 1
    }
    return low
  }
  const time = Math.max(0, elapsedMs)
  const current = points[first(p => p.elapsedMs > time) - 1]
  // Skip repeated fixes during holds. At the destination use the final inbound leg.
  const length = points.at(-1)!.distanceNm
  const end = first(p => p.distanceNm > current.distanceNm || p.distanceNm === length)
  const a = points[end - 1], b = points[end]
  const departure = departureMs(a, b)
  const fraction = time >= b.elapsedMs ? 1 : Math.max(0, (time - departure) / (b.elapsedMs - departure))
  const point = fraction === 0 ? a : fraction === 1 ? b :
    between(a, b, a.distanceNm + fraction * (b.distanceNm - a.distanceNm))
  const course = fraction < 0.5 ? bearingTo(point, b) : bearingTo(point, a) + 180
  return { lat: point.lat, lng: unwrap(point.lng, a.mapLng), bearing: (course + 360) % 360, distanceNm: point.distanceNm }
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
    const departure = departureMs(a, b)
    if (departure > a.elapsedMs) {
      a = { ...a, elapsedMs: departure, name: '' }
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
