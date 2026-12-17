import L from 'leaflet'
import { flightPath, flightPosition, type FlightPlan } from './flight-plan'

const aircraftIcon = L.divIcon({
  className: 'flight-aircraft', iconSize: [38, 38],
  html: `<svg viewBox="0 0 40 40" role="img" aria-label="Poloha letadla">
    <path d="M20 1Q23 3 23 10V14L38 22V26L23 22L22 31L28 35V38L20 36L12 38V35L18 31L17 22L2 26V22L17 14V10Q17 3 20 1Z"/>
  </svg>`,
})

export function createFlightLayer(map: L.Map) {
  const layer = L.layerGroup().addTo(map)
  const aircraft = L.marker([0, 0], { icon: aircraftIcon, interactive: false, keyboard: false })
  const inertia = map.options.inertia
  let displayed: FlightPlan | undefined
  let bounds: L.LatLngBounds

  function clear() {
    layer.clearLayers()
    displayed = undefined
    map.options.inertia = inertia
    map.getContainer().classList.remove('flight-centered')
  }

  function draw(plan: FlightPlan) {
    clear()
    displayed = plan
    const path = flightPath(plan)
    const line = L.polyline(path, { className: 'flight-path', weight: 3, color: '#67e8f9', interactive: false })
    bounds = line.getBounds()
    L.polyline(path, { color: '#0b2232', weight: 6, opacity: .9, interactive: false }).addTo(layer)
    line.addTo(layer)
    const fixes = plan.points.filter(p => p.name)
    // Keep dense track logs in the polyline, without thousands of DOM markers.
    for (const point of fixes.length > 100 ? [fixes[0], fixes.at(-1)!] : fixes) {
      const label = document.createElement('span')
      label.textContent = point.name
      L.circleMarker([point.lat, point.mapLng], {
        radius: 4, color: '#122235', weight: 2, fillColor: '#dbfbff', fillOpacity: 1,
      }).bindTooltip(label).addTo(layer)
    }
  }

  function centeredAircraft() {
    if (!layer.hasLayer(aircraft)) return
    const position = aircraft.getLatLng()
    const center = map.getSize().divideBy(2)
    if (map.latLngToContainerPoint(position).distanceTo(center) < 2) return position
  }

  map.on('move', () => {
    if (displayed) map.getContainer().classList.toggle('flight-centered', !!centeredAircraft())
  })

  function show(plan: FlightPlan, elapsedMs?: number) {
    const changed = displayed !== plan
    const hadAircraft = layer.hasLayer(aircraft)
    if (changed) draw(plan)
    if (elapsedMs === undefined) {
      if (!changed && !hadAircraft) return
      layer.removeLayer(aircraft)
      map.options.inertia = inertia
      map.getContainer().classList.remove('flight-centered')
      map.fitBounds(bounds, { padding: [55, 55], maxZoom: 14, animate: false })
      return
    }

    const position = flightPosition(plan, elapsedMs)
    aircraft.setLatLng(position)
    if (!hadAircraft || changed) {
      // A pending inertial pan must not pull the view off a newly selected time.
      map.options.inertia = false
      aircraft.addTo(layer)
    }
    aircraft.getElement()!.querySelector('svg')!.style.transform = `rotate(${position.bearing}deg)`
    // Leave room for the route on either side of the centered aircraft.
    const zoom = hadAircraft ? map.getZoom() : Math.min(14, map.getBoundsZoom(bounds, false, L.point(110, 110)) - 1)
    map.setView(position, zoom, { animate: false })
    map.getContainer().classList.add('flight-centered')
    return aircraft.getLatLng().wrap()
  }

  return { show, clear, centeredAircraft }
}
