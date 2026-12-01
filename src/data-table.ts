import type { DayEvents, Sky } from './astronomy'
import { lightingControls, lightSources, skyglowMissing, skyglowNote, sourceReadout, type SkyglowReading } from './illuminance-display'
import './data-table.css'

const number = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
const integer = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 })
const day = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', year: 'numeric', timeZone: 'UTC' })
const clock = new Intl.DateTimeFormat('cs-CZ', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'UTC' })

const eventLabels: Record<keyof DayEvents, string> = {
  dawn: 'Začátek občanského rozbřesku',
  sunrise: 'Východ Slunce',
  solarNoon: 'Sluneční poledne',
  sunset: 'Západ Slunce',
  dusk: 'Konec občanského soumraku',
  moonrise: 'Východ Měsíce',
  moonset: 'Západ Měsíce',
}

const sunIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42m0-14.14-1.42 1.42m-11.3 11.3-1.42 1.42"/></svg>'
const moonIcon = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M20.5 14.3A8.8 8.8 0 0 1 9.7 3.5a8.8 8.8 0 1 0 10.8 10.8Z"/></svg>'

function renderEvents(events: DayEvents) {
  const eventKeys = Object.keys(eventLabels) as (keyof DayEvents)[]
  eventKeys.sort((a, b) => (events[a]?.getTime() ?? Infinity) - (events[b]?.getTime() ?? Infinity))
  return eventKeys.map((key) => {
    const time = events[key]
    const body = key === 'moonrise' || key === 'moonset' ? 'moon' : 'sun'
    const value = time
      ? `<time datetime="${time.toISOString()}">${clock.format(time)}</time>`
      : '<span class="dt-absent">Nenastává</span>'
    return `<tr><th scope="row"><i class="dt-dot dt-${body}"></i>${eventLabels[key]}</th><td>${value}</td></tr>`
  }).join('')
}

export function createDataTable(container: HTMLElement) {
  container.innerHTML = `
    <div class="dt-grid">
      <section class="dt-card" aria-label="Poloha těles a podmínky ve vybraném místě">
        <header class="dt-header"><h2>Poloha těles</h2><span class="dt-time"></span></header>
        <table class="dt-positions">
          <thead><tr><th scope="col">Veličina</th>
            <th scope="col"><span class="dt-body dt-sun">${sunIcon} Slunce</span></th>
            <th scope="col"><span class="dt-body dt-moon">${moonIcon} Měsíc</span></th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="dt-section dt-light-heading"><h3 id="dt-light-heading">Osvětlenost</h3>${lightingControls}</div>
        ${skyglowNote}
        <table class="dt-light" aria-labelledby="dt-light-heading">
          <thead><tr><th scope="col">Zdroj světla</th><th scope="col">Na vodorovné ploše</th></tr></thead>
          <tbody></tbody>
        </table>
        <div class="dt-section"><h3>Měsíční fáze</h3></div>
        <dl class="dt-lunar"></dl>
      </section>
      <section class="dt-card" aria-label="Události dne">
        <header class="dt-header"><h2>Události dne</h2><span class="dt-date"></span></header>
        <table class="dt-events">
          <thead><tr><th scope="col">Událost</th><th scope="col">Čas UTC</th></tr></thead>
          <tbody></tbody>
        </table>
      </section>
    </div>`

  // Keep the cloud selector mounted while the timeline updates the table.
  const field = (selector: string) => container.querySelector<HTMLElement>(selector)!
  const time = field('.dt-time'), dateLabel = field('.dt-date')
  const positions = field('.dt-positions'), eventsTable = field('.dt-events')
  const positionRows = field('.dt-positions tbody'), eventRows = field('.dt-events tbody')
  const lightRows = field('.dt-light tbody'), lunar = field('.dt-lunar')
  return (date: Date, latitude: number, longitude: number, sky: Sky, events: DayEvents, skyglow: SkyglowReading) => {
    const place = `${number.format(latitude)}°, ${number.format(longitude)}°`
    time.textContent = clock.format(date) + ' UTC'
    dateLabel.textContent = day.format(date)
    positions.setAttribute('aria-label', `Poloha těles v místě ${place}`)
    eventsTable.setAttribute('aria-label', `Časy událostí v UTC pro místo ${place}`)
    positionRows.innerHTML = `
      <tr><th scope="row">Azimut</th><td>${number.format(sky.sun.azimuth)}°</td><td>${number.format(sky.moon.azimuth)}°</td></tr>
      <tr><th scope="row">Elevace</th><td>${number.format(sky.sun.elevation)}°</td><td>${number.format(sky.moon.elevation)}°</td></tr>`
    lightRows.innerHTML = lightSources.filter(([key]) => key !== 'artificialSkyglow' || skyglow.status !== 'off').map(([key, name]) => {
      const label = key === 'total' && skyglowMissing(skyglow) ? 'Přirozené světlo celkem' : name
      return `<tr><th scope="row">${label}</th><td>${sourceReadout(key, sky.illuminance, skyglow)}</td></tr>`
    }).join('')
    lunar.innerHTML = `
      <div><dt>Fáze</dt><dd class="dt-phase">${sky.moon.phaseName}</dd></div>
      <div><dt>Osvětlená část</dt><dd>${number.format(sky.moon.illumination)} %</dd></div>
      <div><dt>Průběh lunace</dt><dd>${number.format(sky.moon.phase * 100)} %</dd></div>
      <div><dt>Vzdálenost od Země</dt><dd>${integer.format(sky.moon.distance)} km</dd></div>`
    eventRows.innerHTML = renderEvents(events)
  }
}
