import { getSky } from './astronomy'
import { bindChartProbe, minute, shortDate, stamp } from './chart-time'
import type { CloudLayer } from './cloud-skyglow'
import type { CloudCover, IlluminanceModel } from './illuminance'
import { lightingControls, formatIlluminance, selectedModel, skyglowNote, skyglowMissing, type SkyglowReading } from './illuminance-display'
import { getObservationNight, type ObservationNight } from './observation-night'
import { angle, utcTime } from './sky-panels'
import './moon-chart.css'

const detailMax = 5
const day = 24 * 60 * minute
type LightRange = 'detail' | 'full'

type Reading = { total: number; elevation: number }

function timeGrid({ sunset, sunrise }: ObservationNight) {
  return Array.from({ length: 5 }, (_, i) => {
    const time = sunset + (sunrise - sunset) * i / 4
    const date = new Date(time)
    const event = i === 0 ? 'Západ Slunce' : i === 4 ? 'Východ Slunce' : ''
    return `<div class="mc-tick" style="left:${25 * i}%" title="${stamp(time)}">
      <span>${utcTime(date)}<small>${shortDate.format(date)}</small>${event ? `<small>${event}</small>` : ''}</span></div>`
  }).join('')
}

// A linear first millilux includes zero and joins the logarithmic range at 1.
function lightCoordinate(value: number) {
  return value <= 1 ? value : 1 + Math.log(value)
}

// Show time spent above the detail range separately from the curve at 5 mlx.
function overflowStrip(samples: Reading[]) {
  const segments: string[] = []
  let from = samples[0].total > detailMax ? 0 : null
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1].total
    const next = samples[i].total
    if ((prev > detailMax) === (next > detailMax)) continue
    const fraction = (lightCoordinate(detailMax) - lightCoordinate(prev)) / (lightCoordinate(next) - lightCoordinate(prev))
    const x = 100 * (i - 1 + fraction) / (samples.length - 1)
    if (from === null) from = x
    else {
      segments.push(`<i style="left:${from}%;width:${x - from}%"></i>`)
      from = null
    }
  }
  if (from !== null) segments.push(`<i style="left:${from}%;width:${100 - from}%"></i>`)
  return segments.length ? `<div class="mc-overflow"><span>&gt; 5 mlx</span>${segments.join('')}</div>` : ''
}

function drawPlot(plot: HTMLElement, samples: Reading[], grid: string, range: LightRange) {
  const totals = samples.map(sample => sample.total)
  const elevations = samples.map(sample => sample.elevation)
  const lightTicks = range === 'detail' ? [0, 0.2, 0.5, 1, 2, 3, 4, detailMax] : [0, detailMax]
  if (range === 'full') {
    const peak = Math.max(...totals)
    while (lightTicks[lightTicks.length - 1] < peak) lightTicks.push(lightTicks[lightTicks.length - 1] * 10)
  }
  const upper = lightTicks[lightTicks.length - 1]
  const lightY = (value: number) => 100 * (1 - lightCoordinate(value) / lightCoordinate(upper))
  const min = Math.min(0, ...elevations)
  const max = Math.max(0, ...elevations)
  const step = max - min > 90 ? 30 : 15
  const low = Math.floor(min / step) * step
  const high = Math.max(low + step, Math.ceil(max / step) * step)
  const elevationY = (value: number) => 100 * (high - value) / (high - low)
  const rows = lightTicks.map(value =>
    `<div class="mc-light-tick" style="top:${lightY(value)}%"><span>${formatIlluminance(value)}</span></div>`)
  for (let value = low; value <= high; value += step) {
    rows.push(`<div class="mc-elevation-tick${value === 0 ? ' mc-horizon' : ''}" style="top:${elevationY(value)}%"><span>${value}°</span></div>`)
  }
  const points = (values: number[], y: (value: number) => number) => values.map((value, i) =>
    (1000 * i / (values.length - 1)).toFixed(2) + ',' + (10 * y(value)).toFixed(2)).join(' ')
  plot.innerHTML = rows.join('') + grid + (range === 'detail' ? overflowStrip(samples) : '') +
    `<svg class="mc-curves" viewBox="0 0 1000 1000" preserveAspectRatio="none">
      <polyline class="mc-curve mc-light" points="${points(totals, lightY)}"/>
      <polyline class="mc-curve mc-moon" points="${points(elevations, elevationY)}"/>
    </svg>
    <div class="mc-cursor"><i class="mc-light"></i><i class="mc-moon"></i></div>`

  const cursor = plot.querySelector<HTMLElement>('.mc-cursor')!
  const lightDot = cursor.querySelector<HTMLElement>('.mc-light')!
  const moonDot = cursor.querySelector<HTMLElement>('.mc-moon')!
  return (position: number, reading: Reading) => {
    cursor.style.left = position + '%'
    lightDot.hidden = reading.total > upper
    lightDot.style.top = lightY(reading.total) + '%'
    moonDot.style.top = elevationY(reading.elevation) + '%'
  }
}

export function createObservationChart(panel: HTMLElement, spanMinutes: number) {
  panel.innerHTML = `<article class="mc-card" aria-labelledby="mc-title">
    <header class="mc-header">
      <div><h2 id="mc-title">Osvětlenost a elevace Měsíce</h2><time class="mc-time"></time></div>
      <div class="mc-controls">${lightingControls}
        <div class="mc-ranges" role="group" aria-label="Rozsah osvětlenosti">
          <button type="button" value="detail">Do 5 mlx</button><button type="button" value="full">Celý rozsah</button>
        </div></div>
    </header>
    ${skyglowNote}
    <p class="mc-empty" hidden>Pro vybrané místo a střed časové osy nelze určit noc od západu do východu Slunce.</p>
    <dl class="mc-readings">
      <div class="mc-light"><dt title="Osvětlenost na vodorovné ploše"><span class="mc-light-name"></span> <small title="Lineární do 1 mlx, výše logaritmická">· lin/log</small></dt><dd></dd></div>
      <div class="mc-moon"><dt>Elevace Měsíce</dt><dd></dd></div>
    </dl>
    <div class="mc-frame"><div class="mc-plot" aria-hidden="true"></div>
      <input class="mc-probe" type="range" step="1" aria-label="Čas pro odečet osvětlenosti a elevace Měsíce">
    </div>
  </article>`
  const plot = panel.querySelector<HTMLElement>('.mc-plot')!
  const probe = panel.querySelector<HTMLInputElement>('.mc-probe')!
  const timeLabel = panel.querySelector<HTMLTimeElement>('.mc-time')!
  const lightLabel = panel.querySelector<HTMLElement>('.mc-light dd')!
  const lightName = panel.querySelector<HTMLElement>('.mc-light-name')!
  const moonLabel = panel.querySelector<HTMLElement>('.mc-moon dd')!
  const buttons = panel.querySelectorAll<HTMLButtonElement>('.mc-ranges button')
  const halfSpan = spanMinutes * minute / 2
  let midpoint: number, latitude: number, longitude: number, selectedTime: number
  let cloudCover: CloudCover
  let cloudLayer: CloudLayer
  let model: IlluminanceModel
  let skyglowMlx: number | undefined
  let night: ObservationNight | null = null
  let samples: Reading[], grid: string, moveCursor: ReturnType<typeof drawPlot>
  let preferredRange: LightRange | undefined

  function readingAt(time: number): Reading {
    const sky = getSky(new Date(time), latitude, longitude, cloudCover, skyglowMlx, model, cloudLayer)
    return { total: sky.illuminance.total, elevation: sky.moon.elevation }
  }

  function showReading(time: number) {
    if (!night) return
    time = Math.max(night.sunset, Math.min(time, night.sunrise))
    const reading = readingAt(time)
    const light = formatIlluminance(reading.total), moon = angle(reading.elevation, true)
    lightLabel.textContent = light
    moonLabel.textContent = moon
    timeLabel.textContent = stamp(time)
    timeLabel.dateTime = new Date(time).toISOString()
    probe.value = time === night.sunset ? probe.min : time === night.sunrise ? probe.max : String(Math.round(time / minute))
    probe.setAttribute('aria-valuetext', `${stamp(time)}, ${lightName.textContent} ${light}, elevace Měsíce ${moon}`)
    moveCursor(100 * (time - night.sunset) / (night.sunrise - night.sunset), reading)
  }

  function redraw() {
    const range = preferredRange ?? (samples.some(sample => sample.total <= detailMax) ? 'detail' : 'full')
    moveCursor = drawPlot(plot, samples, grid, range)
    for (const button of buttons) button.setAttribute('aria-pressed', String(range === button.value))
  }
  for (const button of buttons) button.onclick = () => {
    preferredRange = button.value === 'detail' ? 'detail' : 'full'
    redraw()
    showReading(selectedTime)
  }
  bindChartProbe(probe, () => night, showReading, () => showReading(selectedTime))

  function drawNight(night: ObservationNight) {
    const { sunset, sunrise } = night
    const duration = sunrise - sunset
    const sampleMinutes = duration > 2 * day ? 30 : 5
    const steps = Math.max(1, Math.ceil(duration / (sampleMinutes * minute)))
    samples = Array.from({ length: steps + 1 }, (_, i) => readingAt(sunset + duration * i / steps))
    grid = timeGrid(night)
    probe.min = String(Math.floor(sunset / minute))
    probe.max = String(Math.ceil(sunrise / minute))
    probe.setAttribute('aria-description', `Západ Slunce ${stamp(sunset)}, východ Slunce ${stamp(sunrise)}.`)
    redraw()
  }

  return (
    intervalStart: number, current: Date, lat: number, lng: number,
    cover: CloudCover, skyglow: SkyglowReading, layer: CloudLayer,
  ) => {
    const center = intervalStart + halfSpan
    lightName.textContent = skyglowMissing(skyglow) ? 'Přirozená osvětlenost' : 'Celková osvětlenost'
    const nightChanged = midpoint !== center || latitude !== lat || longitude !== lng
    // The interval midpoint selects the night. The timeline slider only moves
    // the reading, which showReading clamps to that night's two endpoints.
    if (nightChanged) {
      midpoint = center
      latitude = lat
      longitude = lng
      night = getObservationNight(new Date(center), lat, lng)
      for (const el of panel.querySelectorAll<HTMLElement>('.mc-time, .mc-ranges, .mc-readings, .mc-frame')) el.hidden = !night
      panel.querySelector<HTMLElement>('.mc-empty')!.hidden = !!night
    }
    const nextModel = selectedModel(skyglow)
    if (nightChanged || model !== nextModel || cloudCover !== cover || cloudLayer !== layer || skyglowMlx !== skyglow.millilux) {
      model = nextModel
      cloudCover = cover
      cloudLayer = layer
      skyglowMlx = skyglow.millilux
      if (night) drawNight(night)
    }
    selectedTime = current.getTime()
    showReading(selectedTime)
  }
}
