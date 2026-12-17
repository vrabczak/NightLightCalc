import { defaultCloudLayer, getCloudEffect, type CloudCover, type CloudLayer } from './cloud-skyglow'
import { planFlight, sampleFlight, type FlightPlan, type FlightPoint } from './flight-plan'
import { parseGpx, MAX_GPX_BYTES, type GpxRoute } from './gpx'
import { icon } from './icons'
import { getIlluminance, lorenzSkyglowMlx, type IlluminanceModel } from './illuminance'
import { lightingControls, skyglowNote } from './illuminance-display'
import { getLorenzLpi, isLorenzCoverage } from './lorenz-atlas'
import { createRouteChart, nauticalMiles } from './route-chart'
import './route.css'

const uploadPrompt = 'Vyberte soubor GPX s tratí nebo záznamem letu. Z Leaflet4Flight se načte i čas vzletu.'

export function createRoutePanel(
  panel: HTMLElement, current: () => Date,
  onFlight: (plan?: FlightPlan, takeoff?: number, sample?: FlightPoint) => void,
  onSelect: (point: FlightPoint) => void,
) {
  panel.innerHTML = `
    <div class="route-heading"><h1>Osvětlenost na trati</h1>${lightingControls}</div>
    <article class="route-card">
      <div class="route-form">
        <label class="route-upload">${icon('route')} Nahrát GPX
          <input type="file" accept=".gpx,application/gpx+xml" aria-label="Nahrát GPX">
        </label>
        <div class="route-info" hidden><strong id="route-name"></strong><small id="route-summary"></small>
          <button type="button" id="clear-route">Odebrat trať</button>
        </div>
        <div class="route-inputs" hidden>
          <label>Datum vzletu<input type="date" required></label>
          <label>Čas vzletu (UTC)<input type="time" required></label>
          <label title="Rychlost vůči zemi pro úseky bez údajů o čase a rychlosti">Průměrná GS (kt)<input id="route-speed" type="number" min="0.01" step="any" value="100" required></label>
        </div>
      </div>
      <p id="route-message" role="status">${uploadPrompt}</p>
      ${skyglowNote}
      <div class="route-chart" hidden></div>
    </article>`
  const file = panel.querySelector<HTMLInputElement>('[type=file]')!
  const date = panel.querySelector<HTMLInputElement>('[type=date]')!
  const time = panel.querySelector<HTMLInputElement>('[type=time]')!
  const speed = panel.querySelector<HTMLInputElement>('#route-speed')!
  const inputs = panel.querySelector<HTMLElement>('.route-inputs')!
  const info = panel.querySelector<HTMLElement>('.route-info')!
  const clear = panel.querySelector<HTMLButtonElement>('#clear-route')!
  const summary = panel.querySelector<HTMLElement>('#route-summary')!
  const chart = panel.querySelector<HTMLElement>('.route-chart')!
  const drawChart = createRouteChart(chart, onSelect)
  const message = panel.querySelector<HTMLElement>('#route-message')!
  const note = panel.querySelector<HTMLElement>('.skyglow-note')!
  const retry = note.querySelector<HTMLButtonElement>('.skyglow-retry')!
  let route: GpxRoute | undefined
  let plan: FlightPlan | undefined
  let flight: FlightPoint[] = []
  let takeoff: number | undefined
  let model: IlluminanceModel = 'pessimistic'
  let cover: CloudCover = 'SKC'
  let layer: CloudLayer = defaultCloudLayer
  let glows: number[] | undefined
  let atlas: 'idle' | 'loading' | 'error' | 'outside' | 'ready' = 'idle'
  let timeEdited = false, dateEdited = false
  let resetSelection = true

  function clearChart(text: string) {
    chart.hidden = note.hidden = true
    message.textContent = text
    message.hidden = false
  }

  // Atlas tiles are shared with the map, but the brightness is local to each
  // sample. Bound concurrent lookups and ignore results for a replaced flight.
  async function loadAtlas(samples: FlightPoint[]) {
    atlas = 'loading'
    const values: number[] = []
    try {
      for (let i = 0; i < samples.length; i += 32) {
        const batch = await Promise.all(samples.slice(i, i + 32).map(p => getLorenzLpi(p.lat, p.lng)))
        if (flight !== samples || model !== 'optimistic') return
        values.push(...batch.map(lorenzSkyglowMlx))
      }
      glows = values
      atlas = 'ready'
    } catch {
      if (flight !== samples || model !== 'optimistic') return
      atlas = 'error'
    }
    render()
  }

  function render() {
    const start = takeoff
    if (start === undefined || !flight.length) return
    const optimistic = model === 'optimistic'
    if (optimistic && atlas === 'idle') {
      if (flight.some(p => !isLorenzCoverage(p.lat))) atlas = 'outside'
      else void loadAtlas(flight)
    }
    note.hidden = !optimistic
    note.querySelector<HTMLElement>('.cloud-layer')!.hidden = cover === 'SKC'
    retry.hidden = atlas !== 'error'
    note.querySelector<HTMLElement>('.atlas-link')!.hidden = atlas !== 'ready'
    const { limitMeters } = getCloudEffect(cover, layer)
    note.querySelector('[role=status]')!.textContent = {
      idle: '',
      loading: 'Načítám záři měst podél trati. Zatím je zobrazeno pouze přirozené světlo.',
      outside: 'Část trati leží mimo atlas. Graf ukazuje pouze přirozené světlo.',
      error: 'Atlas se nepodařilo načíst. Graf ukazuje pouze přirozené světlo.',
      ready: limitMeters ? `Použita mezní výška studie ${limitMeters} m.` : '',
    }[atlas]
    const totals = flight.map((p, i) => getIlluminance(
      new Date(start + Math.round(p.elapsedMs)), p.lat, p.lng, cover, optimistic ? glows?.[i] : 0, model, layer,
    ).total)
    message.hidden = true
    chart.hidden = false
    const sample = drawChart(flight, totals, start, optimistic && !glows, resetSelection)
    resetSelection = false
    return sample
  }

  // Only edits to the flight should reposition the map, never an atlas response.
  function updateFlight() {
    takeoff = undefined
    if (flight.length) {
      const start = date.valueAsNumber + time.valueAsNumber
      if (!date.validity.valid || !time.validity.valid) {
        clearChart('Pro zobrazení grafu zadejte datum a čas vzletu v UTC.')
      } else if (!Number.isFinite(new Date(start + flight.at(-1)!.elapsedMs).getTime())) {
        clearChart('Datum příletu je mimo rozsah kalendáře.')
      } else {
        takeoff = start
      }
    }
    const sample = render()
    onFlight(plan, takeoff, sample)
  }

  function updatePlan() {
    if (!route) return
    flight = []
    glows = undefined
    atlas = 'idle'
    summary.textContent = ''
    try {
      plan = planFlight(route, speed.validity.valid ? speed.valueAsNumber : NaN)
      info.hidden = inputs.hidden = false
      speed.parentElement!.hidden = !plan.usesSpeed
      if (!dateEdited && plan.date) date.value = plan.date
      if (!timeEdited) {
        time.step = plan.time && !plan.time.endsWith(':00') ? '1' : '60'
        time.value = plan.time ?? ''
      }
      const last = plan.points.at(-1)!
      const minutes = Math.round(last.elapsedMs / 60_000)
      summary.textContent = `${nauticalMiles(last.distanceNm)} · ${Math.floor(minutes / 60)} h ${minutes % 60} min`
      flight = sampleFlight(plan)
    } catch (error) {
      // An incomplete speed edit invalidates timing but leaves the GPX line intact.
      clearChart(error instanceof Error ? error.message : 'Trať se nepodařilo zpracovat.')
    }
    updateFlight()
  }

  function resetRoute() {
    route = plan = glows = takeoff = undefined
    flight = []
    info.hidden = inputs.hidden = true
    onFlight()
  }
  clear.onclick = () => {
    resetRoute()
    file.value = ''
    clearChart(uploadPrompt)
    file.focus()
  }
  file.onchange = async () => {
    const source = file.files?.[0]
    if (!source) return
    resetRoute()
    clearChart('Načítám trať…')
    try {
      if (source.size > MAX_GPX_BYTES) throw new Error('Soubor GPX smí mít nejvýše 10 MB.')
      const text = await source.text()
      if (file.files?.[0] !== source) return
      route = parseGpx(text)
      panel.querySelector('#route-name')!.textContent = route.name && route.name !== 'LeafletRoute' ? route.name : source.name
      date.value = current().toISOString().slice(0, 10)
      time.value = ''
      resetSelection = true
      speed.value = speed.defaultValue
      timeEdited = dateEdited = false
      updatePlan()
    } catch (error) {
      if (file.files?.[0] === source) clearChart(error instanceof Error ? error.message : 'Soubor nelze načíst.')
    }
  }
  time.oninput = () => { timeEdited = true; updateFlight() }
  date.oninput = () => { dateEdited = true; updateFlight() }
  speed.oninput = updatePlan
  retry.onclick = () => { atlas = 'idle'; render() }
  return {
    setTakeoff(value: Date) {
      dateEdited = timeEdited = true
      date.value = value.toISOString().slice(0, 10)
      time.step = value.getUTCSeconds() ? '1' : '60'
      time.value = value.toISOString().slice(11, 19)
      updateFlight()
    },
    render(nextCover: CloudCover, nextModel: IlluminanceModel, nextLayer: CloudLayer) {
      cover = nextCover
      model = nextModel
      layer = nextLayer
      if (model === 'pessimistic' && atlas === 'loading') atlas = 'idle'
      render()
    },
  }
}
