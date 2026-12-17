import L from 'leaflet'
import { VectorTile, type VectorTileFeature } from '@mapbox/vector-tile'
import Pbf from 'pbf'
import type { Position, Sky } from './astronomy'
import { lightSources, skyglowMissing, sourceReadout, type SkyglowReading } from './illuminance-display'
import { LORENZ_ATLAS_YEAR } from './lorenz-atlas'
import { lunarShadowPath } from './moon-phase'
import { createFlightLayer } from './flight-map'
import type { FlightPlan } from './flight-plan'
import 'leaflet/dist/leaflet.css'
import './map.css'

export interface MapPoint {
  lat: number
  lng: number
}

interface TileAddress {
  z: number
  x: number
  y: number
}

// Bundled OpenFreeMap/OpenMapTiles data, with a world overview and progressively
// more detailed coverage around Prague. The rectangles use inclusive XYZ bounds.
const bundledTiles: Record<number, [number, number, number, number]> = {
  0: [0, 0, 0, 0], 2: [0, 3, 0, 3], 6: [33, 35, 20, 22],
  8: [137, 139, 85, 87], 10: [551, 554, 345, 348],
  11: [1103, 1108, 691, 696], 12: [2210, 2214, 1386, 1389],
}

function localSource(target: TileAddress): TileAddress {
  for (let z = target.z; z >= 0; z--) {
    const region = bundledTiles[z]
    if (!region) continue
    const scale = 2 ** (target.z - z)
    const x = Math.floor(target.x / scale)
    const y = Math.floor(target.y / scale)
    if (x >= region[0] && x <= region[1] && y >= region[2] && y <= region[3]) return { z, x, y }
  }
  return { z: 0, x: 0, y: 0 }
}

interface Ink { color: string; width?: number; dash?: number[] }

const roadWidths: Record<string, number> = {
  motorway: 1.65, trunk: 1.45, primary: 1.25, secondary: 1,
  tertiary: 0.8, minor: 0.54, service: 0.38, track: 0.35, path: 0.3,
}

function ink(layer: string, feature: VectorTileFeature, zoom: number): Ink | undefined {
  const kind = String(feature.properties.class)
  switch (layer) {
    case 'landcover':
      return { color: ({ wood: '#182b35', grass: '#1e2b37', farmland: '#1b2837', ice: '#27394c' } as Record<string, string>)[kind] || '#192737' }
    case 'landuse':
      return { color: ({ residential: '#232e40', industrial: '#293447', commercial: '#283448', retail: '#293749', railway: '#263141', cemetery: '#20323a' } as Record<string, string>)[kind] || '#243142' }
    case 'park': return { color: '#1a3039' }
    case 'building': return { color: '#303d50' }
    case 'aeroway': return { color: '#344153', width: feature.type === 2 ? 1.1 : undefined }
    case 'water': return { color: '#20435a' }
    case 'waterway': return { color: '#2a4d64', width: kind === 'river' ? 1.35 : 0.75 }
    case 'boundary':
      if (Number(feature.properties.admin_level) <= 4) return { color: '#556071', width: 0.8, dash: [4, 4] }
      return undefined
    case 'transportation': {
      if (kind === 'rail' || kind === 'transit') return { color: '#303d4d', width: 0.7, dash: [2, 1] }
      const width = roadWidths[kind]
      if (!width || (kind === 'path' && zoom < 13)) return undefined
      return { color: width >= 1.2 ? '#536179' : width >= 0.8 ? '#414f65' : '#354358', width: width * (zoom >= 13 ? 1.3 : 1) }
    }
    default: return undefined
  }
}

const placeOrder: Record<string, number> = {
  continent: 0, country: 1, state: 2, city: 3, town: 4, suburb: 5, village: 6, neighbourhood: 7, hamlet: 8,
}

function drawPlaces(ctx: CanvasRenderingContext2D, tile: VectorTile, scale: number, x0: number, y0: number, zoom: number) {
  const layer = tile.layers.place
  if (!layer) return
  const names: Array<{ name: string; kind: number; rank: number; x: number; y: number }> = []
  for (let i = 0; i < layer.length; i++) {
    const feature = layer.feature(i)
    const kind = placeOrder[String(feature.properties.class)]
    const name = String(feature.properties.name || '')
    if (!name || kind === undefined || kind > 7 || (kind === 5 && zoom < 10)) continue
    const point = feature.loadGeometry()[0]?.[0]
    if (!point) continue
    const x = point.x * scale / layer.extent - x0
    const y = point.y * scale / layer.extent - y0
    if (x < -180 || x > 436 || y < -70 || y > 326) continue
    names.push({ name, kind, rank: Number(feature.properties.rank || 0), x, y })
  }
  names.sort((a, b) => a.kind - b.kind || a.rank - b.rank || a.name.localeCompare(b.name))
  const placed: Array<{ x: number; y: number; w: number }> = []
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  for (const { name, kind, x, y: anchorY } of names) {
    const major = kind <= 3
    const y = anchorY + (major ? 11 : 0)
    const size = major ? 13 : kind === 4 ? 11 : 10
    ctx.font = `${major ? 600 : 500} ${size}px Arial, sans-serif`
    const w = ctx.measureText(name).width / 2
    if (placed.some(p => Math.abs(x - p.x) < w + p.w + 20 && Math.abs(y - p.y) < 23)) continue
    placed.push({ x, y, w })
    ctx.strokeStyle = '#1b2535'
    ctx.lineWidth = 2.8
    ctx.strokeText(name, x, y)
    ctx.fillStyle = major ? '#94a1b5' : kind === 4 ? '#8493a8' : '#728297'
    ctx.fillText(name, x, y)
  }
}

function paintTile(canvas: HTMLCanvasElement, tile: VectorTile, source: TileAddress, target: TileAddress) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const dpr = canvas.width / 256
  const scale = 256 * 2 ** (target.z - source.z)
  const x0 = target.x * 256 - source.x * scale
  const y0 = target.y * 256 - source.y * scale
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#1a2535'
  ctx.fillRect(0, 0, 256, 256)
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'
  for (const key of ['landcover', 'landuse', 'park', 'building', 'aeroway', 'water', 'waterway', 'boundary', 'transportation']) {
    const layer = tile.layers[key]
    if (!layer) continue
    for (let i = 0; i < layer.length; i++) {
      const feature = layer.feature(i)
      const style = ink(key, feature, source.z)
      if (!style || feature.type < 2) continue
      ctx.beginPath()
      for (const path of feature.loadGeometry()) {
        path.forEach((point, index) => {
          const x = point.x * scale / feature.extent - x0
          const y = point.y * scale / feature.extent - y0
          if (index === 0) ctx.moveTo(x, y)
          else ctx.lineTo(x, y)
        })
        if (feature.type === 3) ctx.closePath()
      }
      if (feature.type === 3) {
        ctx.fillStyle = style.color
        ctx.fill('evenodd')
      } else {
        ctx.strokeStyle = style.color
        ctx.lineWidth = style.width || 1
        ctx.setLineDash(style.dash || [])
        ctx.stroke()
      }
    }
  }
  ctx.setLineDash([])
  drawPlaces(ctx, tile, scale, x0, y0, source.z)
}

function vectorBasemap() {
  const store = new Map<string, Promise<VectorTile>>()
  let endpoint: Promise<string> | undefined
  async function remoteTemplate() {
    if (!endpoint) {
      endpoint = fetch('https://tiles.openfreemap.org/planet').then(async response => {
        if (!response.ok) throw new Error('Map metadata unavailable')
        const { tiles } = await response.json() as { tiles: string[] }
        return tiles[0]
      }).catch(error => { endpoint = undefined; throw error })
    }
    return endpoint
  }
  async function readTile(url: string) {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Map tile unavailable')
    let bytes = await response.arrayBuffer()
    if (new Uint8Array(bytes, 0, Math.min(1, bytes.byteLength))[0] === 0x1f) {
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
      bytes = await new Response(stream).arrayBuffer()
    }
    return new VectorTile(new Pbf(bytes))
  }
  function load(url: string) {
    let promise = store.get(url)
    if (!promise) {
      promise = readTile(url).catch(error => { store.delete(url); throw error })
      if (store.size >= 96) store.delete(store.keys().next().value!)
      store.set(url, promise)
    }
    return promise
  }

  function createTile(coords: L.Coords, done: L.DoneCallback) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256 * Math.min(2, window.devicePixelRatio || 1)
    const bundled = localSource(coords)
    const localPath = `${import.meta.env.BASE_URL}map/${bundled.z}-${bundled.x}-${bundled.y}.pbf`
    void (async () => {
      let rendered = false
      try {
        paintTile(canvas, await load(localPath), bundled, coords)
        rendered = true
      } catch {
        // The global tile source below can recover if a local asset is unavailable.
      }
      done(undefined, canvas)
      if ((rendered && bundled.z === coords.z) || !navigator.onLine || !canvas.isConnected) return
      try {
        const template = await remoteTemplate()
        const url = template.replace('{z}', String(coords.z)).replace('{x}', String(coords.x)).replace('{y}', String(coords.y))
        const data = await load(url)
        if (canvas.isConnected) paintTile(canvas, data, coords, coords)
      } catch { /* The bundled parent tile stays visible while offline. */ }
    })()
    return canvas
  }
  class Cartography extends L.GridLayer {
    protected createTile(coords: L.Coords, done: L.DoneCallback) { return createTile(coords, done) }
  }
  return new Cartography({
    maxNativeZoom: 14, maxZoom: 17, keepBuffer: 1, updateWhenIdle: true,
    attribution: '<a href="https://openfreemap.org/" target="_blank" rel="noopener">OpenFreeMap</a> · <a href="https://openmaptiles.org/" target="_blank" rel="noopener">© OpenMapTiles</a> · <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a>',
  })
}

function addMapLayers(map: L.Map) {
  const dark = vectorBasemap().addTo(map)
  const streets = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 17,
    attribution: '<a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors</a>',
  })
  // The atlas uses 1024 px XYZ tiles. Its file zoom 6 corresponds to Leaflet zoom 8.
  const atlas = L.tileLayer(`https://djlorenz.github.io/astronomy/image_tiles/tiles${LORENZ_ATLAS_YEAR}/tile_{z}_{x}_{y}.png`, {
    minZoom: 2, maxNativeZoom: 8, maxZoom: 17, zoomOffset: -2, tileSize: 1024,
    bounds: [[-65, -180], [75, 180]], opacity: 0.5, zIndex: 2,
    attribution: `<a href="https://djlorenz.github.io/astronomy/lp/colors.html" target="_blank" rel="noopener">Lorenzův atlas ${LORENZ_ATLAS_YEAR} · legenda</a>`,
  })
  const menu = document.createElement('details')
  menu.className = 'map-layers leaflet-control-layers'
  menu.innerHTML = `
    <summary class="leaflet-control-layers-toggle" title="Podklady a vrstvy mapy" aria-label="Podklady a vrstvy mapy"></summary>
    <section class="leaflet-control-layers-list" aria-label="Podklady a vrstvy mapy">
      <div class="leaflet-control-layers-base" role="group" aria-label="Podklad mapy">
        <label><input type="radio" name="map-basemap" value="dark" checked> Tmavá mapa</label>
        <label><input type="radio" name="map-basemap" value="streets"> OpenStreetMap</label>
      </div>
      <div class="leaflet-control-layers-separator"></div>
      <div class="leaflet-control-layers-overlays">
        <label><input type="checkbox"> Lorenzův atlas ${LORENZ_ATLAS_YEAR}</label>
      </div>
    </section>`
  const summary = menu.querySelector('summary')!
  menu.onchange = event => {
    const input = event.target as HTMLInputElement
    if (input.type === 'checkbox') {
      if (input.checked) atlas.addTo(map)
      else atlas.remove()
    } else {
      const useStreets = input.value === 'streets'
      map.removeLayer(useStreets ? dark : streets)
      map.addLayer(useStreets ? streets : dark)
    }
  }
  menu.onkeydown = event => {
    event.stopPropagation()
    if (event.key === 'Escape' && menu.open) {
      menu.open = false
      summary.focus()
    }
  }
  L.DomEvent.disableClickPropagation(menu)
  L.DomEvent.disableScrollPropagation(menu)
  const closeOnOutsideClick = (event: PointerEvent) => {
    if (menu.open && !menu.contains(event.target as Node)) menu.open = false
  }
  const control = new L.Control({ position: 'topright' })
  control.onAdd = () => {
    document.addEventListener('pointerdown', closeOnOutsideClick)
    return menu
  }
  control.onRemove = () => document.removeEventListener('pointerdown', closeOnOutsideClick)
  control.addTo(map)
}

const compassDirections = ['N', 'E', 'S', 'W']
const toRadians = Math.PI / 180
function orbitPoint(angle: number, radius: number) {
  return { x: Math.sin(angle * toRadians) * radius, y: -Math.cos(angle * toRadians) * radius }
}

const sunSymbol = '<circle r="5.1" fill="currentColor"/><path d="M0 -10v2 M0 8v2 M-10 0h2 M8 0h2 M-7 -7l1.5 1.5 M5.5 5.5L7 7 M-7 7l1.5 -1.5 M5.5 -5.5L7 -7" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>'

function moonSymbol(phase: number) {
  return `<svg x="-14" y="-14" width="28" height="28" viewBox="0 0 100 100">
    <circle cx="50" cy="50" r="50" fill="#e1d6ff"/>
    <g fill="#85769d" opacity=".25"><circle cx="33" cy="32" r="8"/><circle cx="65" cy="39" r="13"/><circle cx="48" cy="69" r="6"/></g>
    <path d="${lunarShadowPath(phase)}" fill="#262333"/>
    <circle cx="50" cy="50" r="49" fill="none" stroke="#afa1c9" stroke-width="2"/>
  </svg>`
}

function celestialMarker(name: 'sun' | 'moon', position: Position, radius: number, width: number, symbol: string) {
  const bearing = position.azimuth
  const { x, y } = orbitPoint(bearing, radius)
  const start = orbitPoint(bearing, 18)
  const stop = orbitPoint(bearing, radius - 17)
  const left = orbitPoint(bearing - 13, radius)
  const right = orbitPoint(bearing + 13, radius)
  const outwardLabelFits = Math.abs(x) + 52 <= width / 2
  const labelRight = outwardLabelFits ? x >= 0 : x < 0
  const shift = labelRight ? 22 : -22
  return `<g class="sky-orbit__${name}">
    <path d="M ${start.x} ${start.y} L ${stop.x} ${stop.y}" class="sky-orbit__bearing"/>
    <path d="M ${left.x} ${left.y} A ${radius} ${radius} 0 0 1 ${right.x} ${right.y}" class="sky-orbit__arc"/>
    <g transform="translate(${x} ${y})">
      <g class="${position.elevation < 0 ? 'sky-orbit__below' : ''}">
        <circle r="21" fill="currentColor" opacity=".06"/><circle r="16.5" class="sky-orbit__body"/>${symbol}
      </g>
      <text x="${shift}" y="3.5" text-anchor="${labelRight ? 'start' : 'end'}" class="sky-orbit__value">${Math.round(bearing) % 360}°</text>
    </g></g>`
}

function orbitDiagram(width: number, height: number, sky: Sky) {
  // Leave room above the north label for the map's cloud-cover selector.
  const radius = Math.max(26, Math.min(176, height * .345, height / 2 - 78, width * .37, width / 2 - 30))
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const outer = orbitPoint(i * 5, radius + 5)
    const inner = orbitPoint(i * 5, radius + (i % 6 === 0 ? 13 : 8))
    return `M${outer.x},${outer.y}L${inner.x},${inner.y}`
  }).join('')
  const directions = compassDirections.map((name, i) => {
    const point = orbitPoint(i * 90, radius + 24)
    return `<text class="sky-orbit__direction" x="${point.x}" y="${point.y + 3.5}">${name}</text>`
  }).join('')
  const separation = Math.abs(((sky.sun.azimuth - sky.moon.azimuth + 540) % 360) - 180)
  return `<g transform="translate(${width / 2} ${height / 2})">
    <circle r="${radius}" class="sky-orbit__ring"/>
    <circle r="${radius * .72}" class="sky-orbit__inner"/>
    <path d="M${-radius + 8} 0H-20 M20 0H${radius - 8} M0 ${-radius + 8}V-20 M0 20V${radius - 8}" class="sky-orbit__axes"/>
    <path d="${ticks}" class="sky-orbit__ticks"/>${directions}
    ${celestialMarker('sun', sky.sun, radius, width, sunSymbol)}
    ${celestialMarker('moon', sky.moon, separation < 16 ? Math.max(15, radius - 37) : radius, width, moonSymbol(sky.moon.phase))}
    <g class="sky-orbit__cross"><circle r="11"/><circle r="3" class="sky-orbit__center"/>
    <path d="M0 -17v9 M0 8v9 M-17 0h9 M8 0h9"/></g></g>`
}

export function createSkyMap(element: HTMLElement, initial: MapPoint, onSelect: (point: MapPoint) => void) {
  element.classList.add('sky-map')
  element.setAttribute('aria-label', 'Mapa pro výběr pozorovacího místa')
  const map = L.map(element, {
    center: initial, zoom: 12, minZoom: 2, maxZoom: 17, zoomControl: false,
    attributionControl: true, zoomAnimation: false, fadeAnimation: false,
    // Keep the continuous GPX line in view when dragging over the date line.
    doubleClickZoom: false,
  })
  map.attributionControl.setPrefix(false)
  addMapLayers(map)
  const flight = createFlightLayer(map)
  const overlay = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  overlay.setAttribute('class', 'sky-orbit')
  overlay.setAttribute('aria-hidden', 'true')
  element.appendChild(overlay)
  const lightTag = document.createElement('details')
  lightTag.className = 'map-light'
  lightTag.setAttribute('aria-label', 'Osvětlenost ve vybraném místě')
  lightTag.innerHTML = `
    <summary title="Zobrazit osvětlenost podle zdroje"><span class="map-natural-only" hidden>Přirozené světlo</span><b data-light="total"></b></summary>
    <div class="map-light-detail"><p>Osvětlenost podle zdroje</p>
      <dl>${lightSources.filter(([key]) => key !== 'total').map(([key, name]) =>
        `<div><dt>${name}</dt><dd data-light="${key}"></dd></div>`
      ).join('')}</dl>
    </div>`
  L.DomEvent.disableClickPropagation(lightTag)
  L.DomEvent.disableScrollPropagation(lightTag)
  element.appendChild(lightTag)
  const lightReadouts = lightSources.map(([key]) =>
    [key, lightTag.querySelector<HTMLElement>(`[data-light="${key}"]`)!] as const)
  const naturalOnly = lightTag.querySelector<HTMLElement>('.map-natural-only')!
  const skyglowRow = lightTag.querySelector<HTMLElement>('[data-light="artificialSkyglow"]')!.parentElement!
  let sky: Sky | undefined
  const draw = () => {
    const width = overlay.clientWidth
    const height = overlay.clientHeight
    if (!width || !height || !sky) return
    overlay.setAttribute('viewBox', `0 0 ${width} ${height}`)
    overlay.innerHTML = orbitDiagram(width, height, sky)
  }
  const resize = () => {
    if (!element.clientWidth || !element.clientHeight) return
    map.invalidateSize({ pan: true, debounceMoveend: true })
    draw()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(element)
  let selected = initial
  let positioningFlight = false
  map.on('click', event => map.panTo(event.latlng, { animate: false }))
  map.on('moveend', () => {
    if (positioningFlight) return
    const { lat, lng } = (flight.centeredAircraft() ?? map.getCenter()).wrap()
    // Leaflet rounds the pixel origin when resizing or zooming. Keep the
    // selected coordinates exact while the crosshair occupies the same pixel.
    if (map.project(selected).distanceTo(map.project({ lat, lng })) < 0.75) return
    selected = { lat, lng }
    onSelect(selected)
  })
  return {
    showFlight(plan: FlightPlan, elapsedMs?: number) {
      // Programmatic moves select the exact GPX position, not a rounded map pixel.
      positioningFlight = true
      try {
        selected = flight.show(plan, elapsedMs) ?? map.getCenter().wrap()
        return selected
      } finally {
        positioningFlight = false
      }
    },
    clearFlight: flight.clear,
    isFollowing: () => !!flight.centeredAircraft(),
    setSky(next: Sky, skyglow: SkyglowReading) {
      sky = next
      naturalOnly.hidden = !skyglowMissing(skyglow)
      skyglowRow.hidden = skyglow.status === 'off'
      for (const [key, readout] of lightReadouts) readout.textContent = sourceReadout(key, next.illuminance, skyglow)
      draw()
    },
    setLocation(point: MapPoint) {
      selected = point
      map.panTo(point, { animate: false })
      onSelect(point)
    },
    zoomBy(delta: number) {
      const center = flight.centeredAircraft() ?? map.getCenter()
      map.setView(center, map.getZoom() + delta, { animate: false })
    },
    resize,
    destroy() { observer.disconnect(); lightTag.remove(); overlay.remove(); map.remove() },
  }
}
