import { minute } from './chart-time'
import { getDaylightSegments } from './timeline-daylight'
import type { MapPoint } from './map'

// UTC start and elapsed times in milliseconds. Only the range input uses minutes.
export interface Timeline {
  start: number
  duration: number
  offset: number
  isFlight: boolean
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const dayMs = 24 * 60 * minute
const formatDate = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('cs-CZ', { ...options, timeZone: 'UTC' })
const longDate = formatDate({ day: 'numeric', month: 'long', year: 'numeric' })
const shortDate = formatDate({ weekday: 'short', day: 'numeric', month: 'numeric' })
const compactDate = formatDate({ day: 'numeric', month: 'numeric', year: 'numeric' })

function clock(utc: number) {
  const date = new Date(utc)
  return date.toISOString().slice(11, date.getUTCSeconds() ? 19 : 16)
}

function durationText(ms: number) {
  const total = Math.round(ms / 1000)
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const seconds = total % 60
  return [hours && hours + ' h', minutes && minutes + ' min', seconds && seconds + ' s'].filter(Boolean).join(' ') || '< 1 s'
}

export function timelineJump({ duration }: Timeline) {
  if (duration >= 3 * 60 * minute) return 60 * minute
  if (duration >= 15 * minute) return 5 * minute
  if (duration >= 3 * minute) return minute
  return duration >= 30_000 ? 10_000 : 1000
}

export function renderDaylightBand({ start, duration }: Timeline, point: MapPoint) {
  const band = $('daylight-band')
  // An extreme GPX delay can span years. Avoid computing an unreadable strip for every day.
  band.hidden = duration > 31 * dayMs
  if (band.hidden) return
  const segments = getDaylightSegments(start, start + duration, point.lat, point.lng)
  const ranges = segments.map(segment => {
    const label = segment.daylight ? 'Den' : 'Noc'
    const part = document.createElement('span')
    part.className = segment.daylight ? 'daylight' : 'night'
    part.style.width = (segment.end - segment.start) / duration * 100 + '%'
    part.textContent = label
    part.title = `${label} · ${shortDate.format(segment.start)} ${clock(segment.start)} – ${shortDate.format(segment.end)} ${clock(segment.end)} UTC`
    return part
  })
  band.replaceChildren(...ranges)
  band.setAttribute('aria-label', ranges.map(part => part.title).join('. '))
}

function renderDays(start: number, duration: number) {
  const end = start + duration
  const days = $('day-labels')
  const firstMidnight = (Math.floor(start / dayMs) + 1) * dayMs
  const lastMidnight = Math.floor(end / dayMs) * dayMs
  // Use one date range when a sliver of either day cannot fit its label.
  if (Math.min(firstMidnight - start, end - lastMidnight, dayMs) < duration / 6) {
    days.innerHTML = `<span style="width:100%">${compactDate.format(start)} – ${compactDate.format(end)}</span>`
    return
  }
  const labels = []
  for (let from = start; from < end;) {
    const to = Math.min((Math.floor(from / dayMs) + 1) * dayMs, end)
    const width = (to - from) / duration * 100
    labels.push(`<span style="width:${width}%">${shortDate.format(from)}</span>`)
    from = to
  }
  days.innerHTML = labels.join('')
}

function renderHours({ start, duration, isFlight }: Timeline) {
  const end = start + duration
  const times = [start]
  // Label whole UTC intervals, reserving room for both exact endpoints.
  const steps = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200, 86400]
  const stepSeconds = steps.find(seconds => seconds >= duration / 1000 / 7)
  const step = stepSeconds ? stepSeconds * 1000 : Math.ceil(duration / (6 * dayMs)) * dayMs
  const margin = isFlight ? duration * 0.19 : step
  for (let time = Math.ceil((start + margin) / step) * step; time <= end - margin; time += step) {
    times.push(time)
  }
  times.push(end)
  let previous = start
  const labels = times.map(time => {
    const hide = time !== start && time !== end && Math.min(time - previous, end - time) < 0.30 * duration
    if (!hide) previous = time
    const x = 100 * (time - start) / duration
    return `<span class="${hide ? 'minor-tick' : ''}" style="left:${x}%">${clock(time)}</span>`
  })
  $('hour-labels').innerHTML = labels.join('')
}

export function renderTimelineLabels(range: Timeline, point: MapPoint) {
  const { start, duration, isFlight } = range
  const slider = $<HTMLInputElement>('time-slider')
  slider.step = isFlight ? 'any' : '1'
  slider.max = String(duration / minute)
  slider.setAttribute('aria-label', isFlight ? `Čas letu v UTC od ${clock(start)} do ${clock(start + duration)}` : 'Čas na 36hodinové ose v UTC')
  $('timeline').classList.toggle('flight-timeline', isFlight)
  $('range-badge').textContent = durationText(duration)
  $('start-label').textContent = isFlight ? 'Vzlet' : 'Začátek intervalu'
  $('pick-date').setAttribute('aria-label', isFlight ? 'Změnit datum a čas vzletu v UTC' : 'Vybrat datum a čas pozorování v UTC')
  $('start-day').textContent = longDate.format(start)
  $('compact-day').textContent = compactDate.format(start)
  $('start-hour').textContent = clock(start)
  $('flight-start').hidden = !isFlight
  $('flight-start').querySelector('span')!.textContent = 'Vzlet ' + clock(start)
  const jump = timelineJump(range)
  const step = jump === 60 * minute ? 'hodinu' : durationText(jump)
  for (const [id, direction] of [['prev', 'zpět'], ['next', 'vpřed']]) {
    const button = $(id)
    button.title = `O ${step} ${direction}`
    button.setAttribute('aria-label', button.title)
  }
  renderHours(range)
  renderDays(start, duration)
  renderDaylightBand(range, point)
  renderTimelineCursor(range)
}

export function renderTimelineCursor({ start, offset, duration }: Timeline) {
  const current = start + offset
  const slider = $<HTMLInputElement>('time-slider')
  const hour = $<HTMLTimeElement>('selected-hour')
  hour.dateTime = new Date(current).toISOString()
  hour.textContent = clock(current)
  hour.classList.toggle('with-seconds', hour.textContent.length > 5)
  $('selected-date').textContent = longDate.format(current)
  slider.value = String(offset / minute)
  slider.style.setProperty('--progress', offset / duration * 100 + '%')
  slider.setAttribute('aria-valuetext', longDate.format(current) + ', ' + hour.textContent + ' UTC')
  $<HTMLButtonElement>('prev').disabled = offset === 0
  $<HTMLButtonElement>('next').disabled = offset === duration
}
