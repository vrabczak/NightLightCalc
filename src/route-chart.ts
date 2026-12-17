import type { FlightPoint } from './flight-plan'
import { formatIlluminance, lightCoordinate } from './illuminance-display'

const decimal = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 })
const precise = new Intl.NumberFormat('cs-CZ', { maximumSignificantDigits: 3 })
const formatDistance = (value: number) => value < 1 ? precise.format(value) : decimal.format(value)
const utc = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', hour: '2-digit',
  minute: '2-digit', second: '2-digit', timeZone: 'UTC' })
export const nauticalMiles = (nm: number) => formatDistance(nm) + ' NM'

export function createRouteChart(panel: HTMLElement, onSelect: (point: FlightPoint) => void) {
  panel.innerHTML = `
    <dl class="mc-readings">
      <div class="mc-light"><dt id="route-light-title"></dt><dd id="route-light"></dd></div>
      <div><dt>Vzdálenost od vzletu</dt><dd id="route-distance"></dd></div>
      <div><dt>Průlet UTC</dt><dd><time id="route-when"></time></dd></div>
    </dl>
    <div class="mc-frame">
      <div class="mc-plot" aria-hidden="true"></div>
      <input class="mc-probe" type="range" min="0" max="10000" step="1" aria-label="Vzdálenost na trati">
    </div>
    <p class="route-axis">Vzdálenost od vzletu (NM)</p>
    <div class="route-waypoints" role="group" aria-label="Otočné body"></div>`
  const plot = panel.querySelector<HTMLElement>('.mc-plot')!
  const probe = panel.querySelector<HTMLInputElement>('.mc-probe')!
  const waypoints = panel.querySelector<HTMLElement>('.route-waypoints')!
  const light = panel.querySelector<HTMLElement>('#route-light')!
  const distance = panel.querySelector<HTMLElement>('#route-distance')!
  const when = panel.querySelector<HTMLTimeElement>('#route-when')!
  let samples: FlightPoint[] = []
  let selected = 0

  function drawAxis() {
    const axis = plot.querySelector<HTMLElement>('.route-grid')
    if (!axis || !plot.clientWidth) return
    const width = plot.clientWidth
    const length = samples.at(-1)!.distanceNm
    const minStep = length / Math.max(2, Math.min(10, Math.floor(width / 65)))
    const unit = 10 ** Math.floor(Math.log10(minStep))
    const step = [1, 2, 5, 10].find(factor => factor * unit >= minStep)! * unit
    const ticks = [0]
    for (let at = step; at <= length - minStep * 0.8; at += step) ticks.push(at)
    ticks.push(length)
    axis.replaceChildren()
    for (const at of ticks) {
      const tick = document.createElement('div')
      tick.className = 'mc-tick'
      tick.style.left = 100 * at / length + '%'
      const label = document.createElement('span')
      label.textContent = formatDistance(at)
      label.dataset.fraction = String(at / length)
      tick.append(label)
      axis.append(tick)
    }

    // Leave room for both endpoints. All names, including crowded ones,
    // remain accessible in the row of buttons below the plot.
    const gap = Math.min(64, width / 4)
    const markers: { x: number; index: number }[] = []
    for (const [i, point] of samples.entries()) {
      if (!point.name) continue
      const x = width * point.distanceNm / length
      if (i !== samples.length - 1 && (x - (markers.at(-1)?.x ?? -Infinity) < gap || width - x < gap)) continue
      markers.push({ x, index: i })
    }
    for (const [i, { x, index }] of markers.entries()) {
      const marker = document.createElement('div')
      marker.className = 'route-marker'
      marker.style.left = x / width * 100 + '%'
      const label = document.createElement('span')
      const left = markers[i - 1]?.x ?? -120
      const right = markers[i + 1]?.x ?? width + (width < 500 ? 64 : 110)
      label.style.maxWidth = Math.min(160, x - left, right - x) - 6 + 'px'
      label.textContent = samples[index].name
      label.dataset.sample = String(index)
      marker.append(label)
      axis.append(marker)
    }
  }
  new ResizeObserver(drawAxis).observe(plot)

  return (flight: FlightPoint[], totals: number[], start: number, naturalOnly: boolean, resetSelection: boolean) => {
    panel.querySelector('#route-light-title')!.textContent = naturalOnly ? 'Přirozená osvětlenost' : 'Celková osvětlenost'
    const length = flight.at(-1)!.distanceNm
    const peak = totals.reduce((max, value) => Math.max(max, value), 0)
    const ticks = peak <= 5 ? [0, 0.2, 0.5, 1, 2, 3, 4, 5] : [0, 1, 5]
    while (ticks.at(-1)! < peak) ticks.push(ticks.at(-1)! * 10)
    const top = lightCoordinate(ticks.at(-1)!)
    const y = (value: number) => 100 * (1 - lightCoordinate(value) / top)
    const x = (index: number) => 100 * flight[index].distanceNm / length
    const curve = totals.map((value, i) => (10 * x(i)).toFixed(3) + ',' + (10 * y(value)).toFixed(3)).join(' ')
    const grid = ticks.map(value =>
      `<div class="mc-light-tick" style="top:${y(value)}%"><span>${formatIlluminance(value, true)}</span></div>`)
    plot.innerHTML = grid.join('') + `<div class="route-grid"></div>
      <svg class="mc-curves" viewBox="0 0 1000 1000" preserveAspectRatio="none">
        <polyline class="mc-curve mc-light" points="${curve}"/>
      </svg><div class="mc-cursor"><i class="mc-light"></i></div>`
    const cursor = plot.querySelector<HTMLElement>('.mc-cursor')!
    const dot = cursor.querySelector<HTMLElement>('i')!

    function inspect(index: number, preview = false) {
      const point = flight[index]
      const time = new Date(start + Math.round(point.elapsedMs))
      light.textContent = formatIlluminance(totals[index], true)
      distance.textContent = nauticalMiles(point.distanceNm) + ' · ' + formatDistance(point.distanceNm * 1.852) + ' km'
      when.dateTime = time.toISOString()
      when.textContent = utc.format(time)
      cursor.style.left = x(index) + '%'
      dot.style.top = y(totals[index]) + '%'
      if (preview) return
      selected = index
      probe.value = String(Math.round(x(index) * 100))
      probe.setAttribute('aria-valuetext', [point.name, distance.textContent, when.textContent + ' UTC', light.textContent].filter(Boolean).join(', '))
      waypoints.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false')
      waypoints.querySelector(`[data-sample="${index}"]`)?.setAttribute('aria-pressed', 'true')
    }

    function select(index: number) {
      inspect(index)
      onSelect(flight[index])
    }

    function indexAt(fraction: number) {
      const target = fraction * length
      let lo = 0, hi = flight.length - 1
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2)
        if (flight[mid].distanceNm < target) lo = mid + 1
        else hi = mid
      }
      if (lo > 0 && target - flight[lo - 1].distanceNm < flight[lo].distanceNm - target) lo--
      return lo
    }
    probe.oninput = () => select(indexAt(probe.valueAsNumber / 10000))
    // Clicking an already selected distance does not fire an input event.
    probe.onclick = () => select(selected)
    probe.onkeydown = event => {
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault()
        select(event.key === 'Home' ? 0 : flight.length - 1)
        return
      }
      const delta = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: 1, ArrowDown: -1 }[event.key]
      if (!delta) return
      event.preventDefault()
      select(Math.max(0, Math.min(flight.length - 1, selected + delta)))
    }
    probe.onpointermove = event => {
      if (event.pointerType !== 'mouse' || event.buttons) return
      const rect = probe.getBoundingClientRect()
      inspect(indexAt((event.clientX - rect.left) / rect.width), true)
    }
    probe.onpointerleave = () => inspect(selected)
    if (samples !== flight) {
      samples = flight
      const buttons = document.createDocumentFragment()
      for (const [i, point] of flight.entries()) {
        if (!point.name) continue
        const button = document.createElement('button')
        button.dataset.sample = String(i)
        button.textContent = point.name
        const label = document.createElement('small')
        label.textContent = nauticalMiles(point.distanceNm)
        button.append(label)
        buttons.append(button)
      }
      waypoints.replaceChildren(buttons)
      if (resetSelection) waypoints.scrollLeft = 0
    }
    drawAxis()
    plot.onclick = waypoints.onclick = event => {
      const target = (event.target as Element).closest<HTMLElement>('[data-sample], [data-fraction]')
      if (!target) return
      const { sample, fraction } = target.dataset
      select(sample !== undefined ? Number(sample) : indexAt(Number(fraction)))
    }
    inspect(resetSelection ? 0 : Math.min(selected, flight.length - 1))
    return flight[selected]
  }
}
