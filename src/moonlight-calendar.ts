import { icon } from './icons'
import { getMoonlightMonth, type MoonlightDay, type MoonlightPeriod } from './moonlight'
import './moonlight-calendar.css'

const monthName = new Intl.DateTimeFormat('cs-CZ', { month: 'long', timeZone: 'UTC' })
const monthAndYear = new Intl.DateTimeFormat('cs-CZ', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const weekdayNames = ['Pondělí', 'Úterý', 'Středa', 'Čtvrtek', 'Pátek', 'Sobota', 'Neděle']
const periods = {
  morning: { icon: 'rise', label: 'Půlnoc až východ Slunce' },
  evening: { icon: 'set', label: 'Západ Slunce až půlnoc' },
} as const

function duration(minutes: number) {
  const total = Math.round(minutes)
  return total < 60 ? `${total} min` : `${Math.floor(total / 60)} h ${total % 60} min`
}

function periodValue(name: keyof typeof periods, period: MoonlightPeriod | null, polarNight: boolean) {
  const label = polarNight ? (name === 'morning' ? 'Půlnoc až poledne' : 'Poledne až půlnoc') : periods[name].label
  const detail = period
    ? `${period.score} %. Měsíc nad obzorem ${duration(period.moonUpMinutes)} z ${duration(period.nightMinutes)}.`
    : 'Žádný noční úsek.'
  return `<div class="calendar-value calendar-${name}" title="${label} · ${detail}">
    ${icon(periods[name].icon, 14)}<span class="calendar-sr">${label}, </span>
    <span class="calendar-value-number">${period ? period.score + ' %' : '<span aria-hidden="true">—</span><span class="calendar-sr">žádný noční úsek</span>'}</span>
    <span class="calendar-meter" aria-hidden="true"><i style="width:${period?.score ?? 0}%"></i></span>
  </div>`
}

function dayCell(day: MoonlightDay, today: string) {
  const iso = day.date.toISOString().slice(0, 10)
  return `<td class="calendar-day">
    <time class="calendar-date" datetime="${iso}"${iso === today ? ' aria-current="date"' : ''}>${day.date.getUTCDate()}</time>
    ${periodValue('morning', day.morning, day.polarNight)}
    ${periodValue('evening', day.evening, day.polarNight)}
  </td>`
}

export function createMoonlightCalendar(panel: HTMLElement) {
  const monthOptions = Array.from({ length: 12 }, (_, index) =>
    `<option value="${index}">${monthName.format(Date.UTC(2000, index, 1))}</option>`).join('')
  panel.innerHTML = `
    <div class="calendar-card">
      <header class="calendar-heading">
        <h2>${icon('moon', 20)}Měsíční svit</h2>
        <div class="calendar-navigation">
          <button type="button" class="calendar-prev" aria-label="Předchozí měsíc">${icon('prev', 17)}</button>
          <select id="calendar-month" aria-label="Měsíc">${monthOptions}</select>
          <input id="calendar-year" type="number" min="1" max="9999" step="1" required aria-label="Rok">
          <button type="button" class="calendar-next" aria-label="Další měsíc">${icon('next', 17)}</button>
        </div>
      </header>
      <div class="calendar-key">
        <span class="calendar-morning">${icon('rise', 16)}${periods.morning.label}</span>
        <span class="calendar-evening">${icon('set', 16)}${periods.evening.label}</span>
      </div>
      <table class="calendar-grid">
        <caption class="calendar-sr" aria-live="polite"></caption>
        <thead><tr>${weekdayNames.map(day => `<th scope="col" abbr="${day}">${day.slice(0, 2)}</th>`).join('')}</tr></thead>
        <tbody></tbody>
      </table>
      <p class="calendar-description"></p>
    </div>`
  const month = panel.querySelector<HTMLSelectElement>('#calendar-month')!
  const year = panel.querySelector<HTMLInputElement>('#calendar-year')!
  const prev = panel.querySelector<HTMLButtonElement>('.calendar-prev')!
  const next = panel.querySelector<HTMLButtonElement>('.calendar-next')!
  const displayed = new Date(0)
  let latitude: number, longitude: number
  let timelineDay = ''
  let lastRender = ''

  function draw() {
    const today = new Date().toISOString().slice(0, 10)
    const key = [displayed.getTime(), latitude, longitude, today].join('/')
    if (key === lastRender) return
    const days = getMoonlightMonth(displayed, latitude, longitude)
    const firstColumn = (displayed.getUTCDay() + 6) % 7
    const rows: string[] = []
    for (let week = -firstColumn; week < days.length; week += 7) {
      const cells = Array.from({ length: 7 }, (_, column) => {
        const day = days[week + column]
        return day ? dayCell(day, today) : '<td class="calendar-empty"></td>'
      })
      rows.push(`<tr>${cells.join('')}</tr>`)
    }
    month.value = String(displayed.getUTCMonth())
    year.value = String(displayed.getUTCFullYear())
    prev.disabled = year.value === '1' && month.value === '0'
    next.disabled = year.value === '9999' && month.value === '11'
    panel.querySelector('caption')!.textContent = `Měsíční svit · ${monthAndYear.format(displayed)} · UTC`
    panel.querySelector('tbody')!.innerHTML = rows.join('')
    const notes = ['Skóre 0–100 % udává podíl nočního úseku, kdy je Měsíc nad obzorem, vážený osvětlenou částí jeho kotouče.']
    if (days.some(day => !day.morning || !day.evening)) notes.push('Pomlčka označuje chybějící noční úsek.')
    if (days.some(day => day.polarNight)) notes.push('Při celodenní polární noci se obě části dělí v poledne UTC.')
    panel.querySelector('.calendar-description')!.textContent = notes.join(' ')
    lastRender = key
  }

  function changeMonth(delta: number) {
    displayed.setUTCMonth(displayed.getUTCMonth() + delta)
    draw()
  }
  prev.onclick = () => changeMonth(-1)
  next.onclick = () => changeMonth(1)
  month.onchange = () => {
    displayed.setUTCMonth(Number(month.value))
    draw()
  }
  year.onchange = () => {
    if (year.validity.valid) displayed.setUTCFullYear(year.valueAsNumber)
    year.value = String(displayed.getUTCFullYear())
    draw()
  }

  return (selected: Date, lat: number, lng: number) => {
    const day = selected.toISOString().slice(0, 10)
    if (timelineDay !== day) {
      displayed.setUTCFullYear(selected.getUTCFullYear(), selected.getUTCMonth(), 1)
      timelineDay = day
    }
    latitude = lat
    longitude = lng
    draw()
  }
}
