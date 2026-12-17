export type GpxPoint = {
  lat: number
  lng: number
  name: string
  time?: number
  speedKt?: number
  delayHours: number
}

export type GpxRoute = {
  name: string
  points: GpxPoint[]
  date?: string
  eta?: { hours: number; index: number }
}

export const MAX_GPX_BYTES = 10 * 1024 * 1024

// Match direct children by local name so a point's extensions never stand in for the route's.
function children(parent: Element | undefined, name: string) {
  return Array.from(parent?.children ?? []).filter(el => el.localName === name)
}

function child(parent: Element | undefined, name: string) {
  for (const el of parent?.children ?? []) {
    if (el.localName === name) return el
  }
}

function decimal(value: string | null) {
  const raw = value?.trim()
  return raw && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(raw) ? Number(raw) : NaN
}

function validDate(value: string) {
  const date = new Date(value + 'T00:00:00Z')
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value
}

function pointTime(value: string) {
  const iso = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}:\d{2}(?:\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.exec(value)
  if (!iso || !validDate(iso[1])) return NaN
  return Date.parse(iso[2] ? value : value + 'Z')
}

export function parseGpx(xml: string): GpxRoute {
  if (xml.length > MAX_GPX_BYTES) throw new Error('Soubor GPX smí mít nejvýše 10 MB.')
  if (/<!DOCTYPE/i.test(xml)) throw new Error('Soubor GPX nesmí obsahovat deklaraci DTD.')
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  const root = doc.documentElement
  if (root.localName !== 'gpx' || doc.getElementsByTagNameNS('*', 'parsererror').length) {
    throw new Error('Soubor není platné GPX.')
  }

  const routes = children(root, 'rte')
  const tracks = routes.length ? [] : children(root, 'trk')
  const segments = children(tracks[0], 'trkseg')
  if (routes.length > 1 || tracks.length > 1 || segments.length > 1) {
    throw new Error('Vyberte GPX s jedinou tratí nebo jedním souvislým úsekem záznamu.')
  }
  const nodes = routes.length ? children(routes[0], 'rtept')
    : tracks.length ? children(segments[0], 'trkpt')
    : children(root, 'wpt')
  if (nodes.length < 2) throw new Error('Trať v GPX musí obsahovat alespoň dva body.')
  if (nodes.length > 50_000) throw new Error('Trať v GPX smí obsahovat nejvýše 50 000 bodů.')

  const extensions = child(routes[0], 'extensions')
  const anchor = child(extensions, 'eta')
  const leaflet = root.getAttribute('creator')?.toLowerCase() === 'leaflet4flight' || !!anchor
  const date = (child(extensions, 'date') ?? child(child(extensions, 'tdhHeader'), 'date'))?.textContent.trim()
  if (date && !validDate(date)) throw new Error('Neplatné datum trati v GPX.')
  let eta
  if (anchor) {
    const hours = decimal(anchor.textContent)
    const index = decimal(anchor.getAttribute('etartept'))
    if (!Number.isFinite(hours) || !Number.isInteger(index) || index < 0 || index >= nodes.length) {
      throw new Error('Neplatný čas nebo index bodu ETA v GPX.')
    }
    eta = { hours, index }
  }

  const points = nodes.map((node, i) => {
    const lat = decimal(node.getAttribute('lat'))
    const lng = decimal(node.getAttribute('lon'))
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) throw new Error(`Neplatné souřadnice bodu ${i + 1} v GPX.`)
    const fallback = tracks.length ? (i === 0 ? 'Start' : i === nodes.length - 1 ? 'Cíl' : '') : String(i + 1)
    const name = child(node, 'name')?.textContent.trim() || fallback
    const stamp = child(node, 'time')
    const time = stamp ? pointTime(stamp.textContent.trim()) : undefined
    if (time !== undefined && !Number.isFinite(time)) throw new Error(`Neplatný čas bodu ${i + 1} v GPX.`)
    const data = child(node, 'extensions')
    const gs = child(data, 'gs')
    const speedKt = gs ? decimal(gs.textContent) : leaflet ? 100 : undefined
    const delayHours = decimal(child(data, 'delay')?.textContent ?? '0')
    if (speedKt !== undefined && (!Number.isFinite(speedKt) || speedKt <= 0)) throw new Error(`Neplatná rychlost u bodu ${i + 1} v GPX.`)
    if (!Number.isFinite(delayHours) || delayHours < 0) throw new Error(`Neplatné zdržení u bodu ${i + 1} v GPX.`)
    return { lat, lng, name, time, speedKt, delayHours }
  })

  const name = child(routes[0] ?? tracks[0], 'name')?.textContent.trim() ?? ''
  return { name, points, date: date || undefined, eta }
}
