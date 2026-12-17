import '@fontsource-variable/inter/wght.css'
import '@fontsource/ibm-plex-mono/latin-400.css'
import '@fontsource/ibm-plex-mono/latin-500.css'
import './style.css'
import './pwa'
import { getDayEvents, getSky, type DayEvents } from './astronomy'
import { createSkyMap, type MapPoint } from './map'
import { createDataTable } from './data-table'
import { lorenzSkyglowMlx } from './illuminance'
import { defaultCloudLayer, getCloudEffect, type CloudCover, type CloudLayer } from './cloud-skyglow'
import { lightingControls, selectedModel, skyglowNote, type SkyglowReading } from './illuminance-display'
import { getLorenzLpi, isLorenzCoverage } from './lorenz-atlas'
import { createRoutePanel } from './route-panel'
import type { FlightPlan, FlightPoint } from './flight-plan'
import { createObservationChart } from './observation-chart'
import { createMoonlightCalendar } from './moonlight-calendar'
import { createDatePicker } from './date-picker'
import { minute } from './chart-time'
import { renderDaylightBand, renderTimelineCursor, renderTimelineLabels, timelineJump, type Timeline } from './timeline'
import { icon } from './icons'
import { elevationGauge, skyCard, updateSkyPanels, utcTime } from './sky-panels'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const prague = { lat: 50.0755, lng: 14.4378 }
const midnightUTC = (date: Date) => new Date(date).setUTCHours(0, 0, 0, 0)
const openedAt = new Date()
const observation: Timeline = {
  start: midnightUTC(openedAt), duration: 36 * 60 * minute,
  offset: (openedAt.getUTCHours() * 60 + openedAt.getUTCMinutes()) * minute, isFlight: false,
}
let timeline = observation
let point: MapPoint = { ...prague }
let cloudCover: CloudCover = 'SKC'
let cloudLayer = defaultCloudLayer
let skyglow: SkyglowReading = { status: 'off' }
let skyglowRequest = 0
const tabs = ['map', 'table', 'chart', 'route', 'calendar'] as const
let tab: (typeof tabs)[number] = 'map'
let eventKey = ''
let dayEvents: DayEvents
let playback: number | undefined
let noticeTimer: number | undefined
let flight: FlightPlan | undefined
let passage: FlightPoint | undefined

$('app').innerHTML = `
  <header class="app-header"><div class="header-inner">
    <div class="brand"><span class="brand-icon"><svg viewBox="0 0 42 42" aria-hidden="true"><g transform="rotate(-32 21 21)" fill="none" stroke="currentColor"><circle cx="21" cy="21" r="10.2" stroke-width="2.2"/><ellipse cx="21" cy="21" rx="18" ry="5.8" stroke-width="2.2"/></g><circle cx="32.5" cy="6.4" r="1.8" fill="currentColor"/></svg></span><span class="brand-name">NightLightCalc</span></div>
    <nav class="tabs" role="tablist" aria-label="Zobrazení">
      <button id="map-tab" class="tab active" role="tab" aria-selected="true" aria-controls="map-panel">${icon('map')} Mapa</button>
      <button id="table-tab" class="tab" role="tab" aria-selected="false" tabindex="-1" aria-controls="table-panel">${icon('table')} Tabulka</button>
      <button id="chart-tab" class="tab" role="tab" aria-selected="false" tabindex="-1" aria-controls="chart-panel">${icon('chart')} Graf</button>
      <button id="route-tab" class="tab" role="tab" aria-selected="false" tabindex="-1" aria-controls="route-panel">${icon('route')} Trať</button>
      <button id="calendar-tab" class="tab" role="tab" aria-selected="false" tabindex="-1" aria-controls="calendar-panel">${icon('calendar')} Kalendář</button>
    </nav>
    <div class="header-meta"><span id="network" class="network"><i></i><span></span></span><span class="meta-separator"></span><span class="utc-clock">${icon('clock', 15)}<time id="clock"></time><b>UTC</b></span></div>
  </div></header>
  <main>
    <div id="overview" class="overview-heading"><div><h1>Slunce a Měsíc</h1>
      <div class="location-line">${icon('pin', 15)}<span id="place"></span><i></i><span class="coordinates" id="coordinates"></span></div>
    </div><div id="interval-control" class="interval-control"><span><span id="start-label"></span> <b>UTC</b></span>
      <button id="pick-date" type="button" aria-label="Vybrat datum a čas pozorování v UTC">${icon('calendar', 17)}<span id="start-day"></span><span id="compact-day"></span><i></i><span id="start-hour"></span>${icon('chevron', 14)}</button>
    </div></div>
    <div class="observation-scroll" id="observation-scroll">
    <section id="map-panel" class="map-layout" role="tabpanel" aria-labelledby="map-tab">
      <article class="map-card">
        <div class="map-heading"><h2><span>${icon('compass', 20)}</span>Azimutální mapa</h2></div>
        <div class="map-content">${elevationGauge('sun')}<div class="map-viewport">
          <div id="map" aria-label="Mapa pozorovacího místa"></div>
          <button type="button" id="flight-start" hidden title="Vrátit časovou osu na vzlet">${icon('route', 15)}<span></span></button>
          ${lightingControls}
          <div class="map-tools"><div class="zoom-box"><button id="zoom-in" aria-label="Přiblížit mapu" title="Přiblížit">${icon('plus', 16)}</button><button id="zoom-out" aria-label="Oddálit mapu" title="Oddálit">${icon('minus', 16)}</button></div>
          <button type="button" id="geolocate" aria-label="Moje poloha" title="Moje poloha">${icon('locate', 17)}</button></div>
          <div id="notice" role="status" hidden></div>
          <div id="twilight-details" hidden><strong>Občanský rozbřesk a soumrak</strong><span>Slunce mezi −6° a obzorem</span>
          <div>Začátek rozbřesku<b id="dawn-time"></b></div><div>Konec soumraku<b id="dusk-time"></b></div></div>
          </div>${elevationGauge('moon')}
        </div>
        ${skyglowNote}
        <div class="map-foot"><span>${icon('hand', 14)} Posunutím mapy vyberete místo.</span><button id="show-details" aria-controls="sky-cards">Podrobnosti ${icon('chevron', 14)}</button><button id="twilight-key" aria-controls="twilight-details" aria-expanded="false"><i></i> Rozbřesk a soumrak <b>−6° až 0°</b></button></div>
      </article>
      <div class="sky-cards" id="sky-cards" tabindex="-1">${skyCard('sun')}${skyCard('moon')}</div>
    </section>
    <section id="table-panel" role="tabpanel" aria-labelledby="table-tab" hidden></section>
    <section id="chart-panel" role="tabpanel" aria-labelledby="chart-tab" hidden></section>
    <section id="route-panel" role="tabpanel" aria-labelledby="route-tab" hidden></section>
    <section id="calendar-panel" role="tabpanel" aria-labelledby="calendar-tab" hidden></section>
    <footer><span>${icon('globe', 14)} Všechny časy jsou uvedeny v UTC.</span><span id="body-key"><i class="legend-dot sun-dot"></i>Slunce<i class="legend-dot moon-dot"></i>Měsíc</span></footer>
    </div>
    <section id="timeline" class="timeline" aria-labelledby="timeline-title">
      <div class="timeline-top"><h2 id="timeline-title">${icon('clock', 20)}Časová osa <span id="range-badge" class="range-badge"></span></h2>
        <div class="playback"><button id="prev" class="step" title="O hodinu zpět" aria-label="O hodinu zpět">${icon('prev', 15)}</button>
        <button id="play" class="play" aria-label="Přehrát časovou osu" title="Přehrát časovou osu">${icon('play', 15)}</button>
        <button id="next" class="step" title="O hodinu vpřed" aria-label="O hodinu vpřed">${icon('next', 15)}</button><i></i>
        <button id="now" class="now" title="Nastavit aktuální čas">${icon('now', 15)}Nyní</button>
        <button id="flight-end" class="now" title="Přejít na přílet" hidden>${icon('route', 15)}Přílet</button></div>
      </div>
      <div class="timeline-bottom"><div class="selected-time"><div><time id="selected-hour"></time><b>UTC</b></div><span id="selected-date"></span></div>
        <div class="slider-cell"><div id="daylight-band" class="daylight-band" role="img"></div>
          <div class="slider-rail"><div class="ruler-lines"></div><input id="time-slider" type="range" min="0"></div>
          <div id="hour-labels" class="hour-labels"></div><div id="day-labels" class="day-labels"></div>
        </div>
      </div>
    </section>
  </main>`

function showNotice(message: string) {
  $('notice').textContent = message
  $('notice').hidden = false
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => { $('notice').hidden = true }, 6000)
}

const renderTable = createDataTable($('table-panel'))
const renderChart = createObservationChart($('chart-panel'))
const renderCalendar = createMoonlightCalendar($('calendar-panel'))
const map = createSkyMap($('map'), point, selectPoint)
const route = createRoutePanel($('route-panel'), () => new Date(observationTime()), updateFlight, selectPassage)

function updateFlight(plan?: FlightPlan, departure?: number, sample?: FlightPoint) {
  stopPlayback()
  flight = plan
  if (!flight) map.clearFlight()
  if (plan && departure !== undefined) {
    const duration = Math.max(1, Math.round(plan.points.at(-1)!.elapsedMs))
    const sameStart = timeline.isFlight && timeline.start === departure
    // A speed edit retimes the selected route sample. A manual time stays within the new bounds.
    passage = sameStart && passage ? sample : undefined
    const elapsed = passage ? Math.round(passage.elapsedMs) : sameStart ? timeline.offset : 0
    timeline = { start: departure, duration, offset: Math.min(elapsed, duration), isFlight: true }
  } else {
    passage = undefined
    timeline = observation
  }
  renderTimelineLabels(timeline, point)
  updateClock()
  // Reading the file can finish after the user has left the route panel.
  if (tab !== 'route') renderTime()
}

function selectPassage(sample: FlightPoint) {
  if (!timeline.isFlight || passage === sample) return
  passage = sample
  timeline.offset = Math.round(sample.elapsedMs)
  renderTimelineCursor(timeline)
}

function observationTime() {
  return timeline.start + timeline.offset
}

function selectPoint(next: MapPoint) {
  if (next.lat === point.lat && next.lng === point.lng) return render()
  point = next
  renderDaylightBand(timeline, point)
  if (skyglow.status === 'off') render()
  else void refreshSkyglow(true)
}

function renderTime() {
  if (tab !== 'map' || !flight) return render()
  // The input uses whole milliseconds. Use exact plan times at turns and landing.
  let elapsed: number | undefined
  if (timeline.isFlight) {
    elapsed = timeline.offset === timeline.duration ? flight.points.at(-1)!.elapsedMs : passage?.elapsedMs ?? timeline.offset
  }
  selectPoint(map.showFlight(flight, elapsed))
}

$('flight-start').onclick = () => setOffset(0)
$('flight-end').onclick = () => setOffset(timeline.duration)
createDatePicker($<HTMLButtonElement>('pick-date'), () => ({
  date: new Date(timeline.isFlight ? timeline.start : observationTime()), isFlight: timeline.isFlight,
}), value => {
  if (timeline.isFlight) return route.setTakeoff(value)
  observation.start = midnightUTC(value)
  renderTimelineLabels(timeline, point)
  setOffset(value.getTime() - observation.start)
})

function coordinates() {
  return `${Math.abs(point.lat).toFixed(4)}° ${point.lat < 0 ? 'S' : 'N'}<span class="coord-comma">,</span> ${Math.abs(point.lng).toFixed(4)}° ${point.lng < 0 ? 'W' : 'E'}`
}

function render() {
  if (tab === 'route') {
    route.render(cloudCover, selectedModel(skyglow), cloudLayer)
    return
  }
  const current = new Date(observationTime())
  const sky = getSky(current, point.lat, point.lng, cloudCover, skyglow.millilux, selectedModel(skyglow), cloudLayer)
  const key = [midnightUTC(current), point.lat, point.lng].join('/')
  if (key !== eventKey) {
    dayEvents = getDayEvents(current, point.lat, point.lng)
    eventKey = key
  }
  const inPrague = Math.abs(point.lat - prague.lat) < 0.045 && Math.abs(point.lng - prague.lng) < 0.07
  let place = inPrague ? 'Praha, Česko' : 'Vybrané místo'
  if (tab === 'map' && timeline.isFlight && map.isFollowing()) {
    place = timeline.offset === timeline.duration ? 'V cíli' : 'Na trati'
  }
  $('place').textContent = place
  $('coordinates').innerHTML = coordinates()
  renderTimelineCursor(timeline)
  if (tab === 'map') {
    map.setSky(sky, skyglow)
    updateSkyPanels(sky, dayEvents)
    $('twilight-key').title = $('twilight-band').title
    $('dawn-time').textContent = dayEvents.dawn ? utcTime(dayEvents.dawn) + ' UTC' : 'Nenastává'
    $('dusk-time').textContent = dayEvents.dusk ? utcTime(dayEvents.dusk) + ' UTC' : 'Nenastává'
  } else if (tab === 'table') {
    renderTable(current, point.lat, point.lng, sky, dayEvents, skyglow)
  } else if (tab === 'chart') {
    renderChart(timeline.start + timeline.duration / 2, current, point.lat, point.lng, cloudCover, skyglow, cloudLayer)
  } else {
    renderCalendar(current, point.lat, point.lng)
  }
}

function changeTab(next: typeof tab) {
  const fromRoute = tab === 'route'
  $('observation-scroll').scrollTop = 0
  tab = next
  const hideTimeline = next === 'calendar' || next === 'route'
  $('overview').hidden = next === 'route'
  $('interval-control').hidden = hideTimeline
  $('timeline').hidden = hideTimeline
  $('body-key').hidden = hideTimeline || next === 'chart'
  if (hideTimeline) stopPlayback()
  for (const name of tabs) {
    const active = name === next
    const button = $(name + '-tab')
    button.classList.toggle('active', active)
    button.setAttribute('aria-selected', String(active))
    button.tabIndex = active ? 0 : -1
    $(name + '-panel').hidden = !active
  }
  if (next === 'map') map.resize()
  else if (fromRoute && next !== 'route' && passage) return selectPoint(passage)
  renderTime()
}

const cloudSelects = document.querySelectorAll<HTMLSelectElement>('.cloud-control select')
for (const select of cloudSelects) {
  select.value = cloudCover
  select.onchange = () => {
    cloudCover = select.value as CloudCover
    for (const other of cloudSelects) other.value = cloudCover
    displaySkyglow()
  }
}

const modelSelects = document.querySelectorAll<HTMLSelectElement>('.model-control select')
const skyglowNotes = document.querySelectorAll<HTMLElement>('#map-panel .skyglow-note, #table-panel .skyglow-note, #chart-panel .skyglow-note')
const skyglowMessages = {
  off: '',
  loading: 'Načítám záři měst. Zatím je zobrazeno pouze přirozené světlo.',
  outside: 'Místo je mimo pokrytí atlasu. Zobrazeno je pouze přirozené světlo.',
  error: 'Data atlasu se nepodařilo načíst. Zobrazeno je pouze přirozené světlo.',
  ready: 'Světlo hvězd a pozadí oblohy se mění podle místa, data a času UTC. Odhad městské záře vychází z atlasu.',
} as const

function displaySkyglow(reading: SkyglowReading = skyglow) {
  skyglow = reading
  const cloudy = reading.status !== 'off' && cloudCover !== 'SKC'
  let message: string = skyglowMessages[reading.status]
  if (cloudy && reading.status === 'ready') {
    const { limitMeters } = getCloudEffect(cloudCover, cloudLayer)
    message = limitMeters === null ? '' : `Použita mezní výška studie ${limitMeters} m.`
  }
  for (const select of modelSelects) select.value = selectedModel(reading)
  for (const note of skyglowNotes) {
    note.hidden = reading.status === 'off'
    note.querySelector<HTMLElement>('.cloud-layer')!.hidden = !cloudy
    note.querySelector<HTMLElement>('[role="status"]')!.textContent = message
    note.querySelector<HTMLButtonElement>('.skyglow-retry')!.hidden = reading.status !== 'error'
    note.querySelector<HTMLElement>('.atlas-link')!.hidden = cloudy || reading.status !== 'ready'
  }
  render()
}

async function refreshSkyglow(enabled: boolean) {
  const request = ++skyglowRequest
  if (!enabled || !navigator.onLine) {
    displaySkyglow({ status: 'off' })
    return
  }
  if (!isLorenzCoverage(point.lat)) {
    displaySkyglow({ status: 'outside' })
    return
  }
  displaySkyglow({ status: 'loading' })
  let lpi: number
  try {
    lpi = await getLorenzLpi(point.lat, point.lng)
  } catch {
    if (request === skyglowRequest) displaySkyglow({ status: 'error' })
    return
  }
  if (request === skyglowRequest) displaySkyglow({ status: 'ready', millilux: lorenzSkyglowMlx(lpi) })
}

for (const select of modelSelects) {
  select.onchange = () => { void refreshSkyglow(select.value === 'optimistic') }
}
for (const note of skyglowNotes) {
  note.querySelector<HTMLButtonElement>('.skyglow-retry')!.onclick = () => { void refreshSkyglow(true) }
}

const bases = document.querySelectorAll<HTMLInputElement>('.cloud-layer input')
for (const input of bases) {
  input.onkeydown = event => { if (event.key === 'Enter') input.blur() }
  input.onchange = () => {
    if (input.validity.valid) cloudLayer = { baseFt: input.valueAsNumber }
    for (const other of bases) other.value = String(cloudLayer.baseFt)
    displaySkyglow()
  }
}

for (const [index, name] of tabs.entries()) {
  $(name + '-tab').addEventListener('click', () => changeTab(name))
  $(name + '-tab').addEventListener('keydown', event => {
    let next: typeof tab
    switch (event.key) {
      case 'ArrowLeft': next = tabs[(index + tabs.length - 1) % tabs.length]; break
      case 'ArrowRight': next = tabs[(index + 1) % tabs.length]; break
      case 'Home': next = tabs[0]; break
      case 'End': next = tabs[tabs.length - 1]; break
      default: return
    }
    event.preventDefault()
    changeTab(next)
    $(next + '-tab').focus()
  })
}
$('zoom-in').onclick = () => map.zoomBy(1)
$('show-details').onclick = () => {
  $('sky-cards').focus({ preventScroll: true })
  $('sky-cards').scrollIntoView({ block: 'start' })
}
$('zoom-out').onclick = () => map.zoomBy(-1)
function toggleTwilight(open: boolean) {
  $('twilight-details').hidden = !open
  for (const id of ['twilight-key', 'twilight-band']) $(id).setAttribute('aria-expanded', String(open))
}
for (const id of ['twilight-key', 'twilight-band']) {
  $(id).onclick = () => toggleTwilight($('twilight-details').hidden)
}
document.addEventListener('pointerdown', event => {
  if (!(event.target as Element).closest('#twilight-key, #twilight-band, #twilight-details')) toggleTwilight(false)
})
document.addEventListener('keydown', event => { if (event.key === 'Escape') toggleTwilight(false) })
$('geolocate').onclick = () => {
  if (!navigator.geolocation) { showNotice('Tento prohlížeč nepodporuje určení polohy.'); return }
  const button = $<HTMLButtonElement>('geolocate')
  button.disabled = true
  navigator.geolocation.getCurrentPosition(result => {
    button.disabled = false
    map.setLocation({ lat: result.coords.latitude, lng: result.coords.longitude })
  }, error => {
    button.disabled = false
    showNotice(error.code === 1 ? 'Přístup k poloze je zakázán. Místo můžete vybrat na mapě.' : 'Polohu se nepodařilo určit. Místo můžete vybrat na mapě.')
  }, {timeout: 10000, maximumAge: 60000})
}

function stopPlayback() {
  clearInterval(playback)
  playback = undefined
  $('play').innerHTML = icon('play', 15)
  $('play').setAttribute('aria-label', 'Přehrát časovou osu')
  $('play').title = 'Přehrát časovou osu'
}

$('play').onclick = () => {
  if (playback !== undefined) { stopPlayback(); return }
  if (timeline.offset >= timeline.duration) { passage = undefined; timeline.offset = 0 }
  $('play').innerHTML = icon('pause', 15)
  $('play').setAttribute('aria-label', 'Pozastavit časovou osu')
  $('play').title = 'Pozastavit časovou osu'
  renderTime()
  // Give even a short flight enough frames, and always land exactly at the end.
  const step = timeline.isFlight ? Math.max(1, Math.ceil(timeline.duration / 120)) : 5 * minute
  playback = window.setInterval(() => {
    passage = undefined
    timeline.offset = Math.min(timeline.offset + step, timeline.duration)
    if (timeline.offset === timeline.duration) stopPlayback()
    renderTime()
  }, 140)
}

function setOffset(next: number) {
  stopPlayback()
  passage = undefined
  timeline.offset = Math.max(0, Math.min(Math.round(next), timeline.duration))
  renderTime()
}
$('prev').onclick = () => setOffset(timeline.offset - timelineJump(timeline))
$('next').onclick = () => setOffset(timeline.offset + timelineJump(timeline))
const slider = $<HTMLInputElement>('time-slider')
slider.oninput = () => setOffset(slider.valueAsNumber * minute)
slider.onkeydown = event => {
  if (!timeline.isFlight) return
  const step = timeline.duration < 5 * minute ? 1000 : minute
  const delta = { ArrowRight: step, ArrowUp: step, ArrowLeft: -step, ArrowDown: -step }[event.key]
  if (!delta) return
  event.preventDefault()
  setOffset(timeline.offset + delta)
}
$('now').onclick = () => {
  const now = new Date()
  if (timeline.isFlight) return setOffset(now.getTime() - timeline.start)
  const nowMinute = now.setUTCSeconds(0, 0)
  if (nowMinute < observation.start || nowMinute > observation.start + observation.duration) {
    observation.start = midnightUTC(now)
    renderTimelineLabels(timeline, point)
  }
  setOffset(nowMinute - observation.start)
}
function updateNetwork() {
  const offline = !navigator.onLine
  $('network').classList.toggle('offline', offline)
  $('network').querySelector('span')!.textContent = offline ? 'Offline' : 'Online'
  for (const select of modelSelects) {
    select.querySelector<HTMLOptionElement>('option[value="optimistic"]')!.disabled = offline
  }
  // Invalidate pending atlas requests too, even if a tile is already cached.
  if (offline && skyglow.status !== 'off') void refreshSkyglow(false)
}
function updateClock() {
  const now = new Date()
  $('clock').textContent = now.toISOString().slice(11, 19)
  const elapsed = now.getTime() - timeline.start
  const outsideFlight = timeline.isFlight && (elapsed < 0 || elapsed > timeline.duration)
  $('now').hidden = outsideFlight
  $('flight-end').hidden = !outsideFlight
}
window.addEventListener('online', updateNetwork)
window.addEventListener('offline', updateNetwork)
updateNetwork()
updateClock()
window.setInterval(updateClock, 1000)
renderTimelineLabels(timeline, point)
render()
