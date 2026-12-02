import { icon } from './icons'
import { lunarShadowPath } from './moon-phase'
import type { DayEvents, Sky } from './astronomy'

type Body = 'sun' | 'moon'
const names = { sun: 'Slunce', moon: 'Měsíc' }
const formatNumber = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

export function angle(value: number, signed = false) {
  const rounded = Math.round(value * 10) / 10
  const sign = rounded < 0 ? '−' : signed && rounded > 0 ? '+' : ''
  return sign + formatNumber.format(Math.abs(rounded)) + '°'
}

export function utcTime(date: Date | null) {
  return date ? date.toISOString().slice(11, 16) : '—'
}

export function elevationGauge(body: Body) {
  const majorTicks = [90, 60, 30, 0, -30, -60, -90].map(value =>
    `<span class="gauge-tick" style="top:${(90 - value) / 1.8}%">${value < 0 ? '−' : ''}${Math.abs(value)}°</span>`
  ).join('')
  return `<div class="gauge ${body}" id="${body}-gauge" role="group" aria-label="Elevace ${names[body]}">
    <div class="gauge-heading">${icon(body, 19)}<span>${names[body]}</span></div>
    <div class="gauge-area"><div class="gauge-ticks"></div>${majorTicks}
      ${body === 'sun' ? '<button type="button" class="twilight-band" id="twilight-band" aria-label="Časy občanského rozbřesku a soumraku" aria-controls="twilight-details" aria-expanded="false"></button>' : ''}
      <div class="gauge-needle"><b id="${body}-needle"></b></div>
    </div>
    <div class="gauge-foot">Elevace</div>
  </div>`
}

export function skyCard(body: Body) {
  const isSun = body === 'sun'
  return `<article class="sky-card ${body}">
    <div class="card-visual" id="${body}-visual" aria-hidden="true"><div class="orbit-art"></div>
      <div class="body-art"><img src="${import.meta.env.BASE_URL}bodies/${body}.webp" alt="" />
      ${isSun ? '' : '<svg viewBox="0 0 100 100"><path id="lunar-shadow" fill="#121224" fill-opacity=".85"/></svg>'}</div>
    </div>
    <div class="card-heading"><span class="card-emblem">${icon(body, 22)}</span><h2>${names[body]}</h2></div>
    <div class="body-status" id="${body}-status"></div>
    <div class="measurements">
      <div><span>Azimut</span><strong id="${body}-az"></strong></div>
      <div><span>Elevace</span><strong id="${body}-el"></strong></div>
    </div>
    ${isSun ? '' : `<div class="card-bottom"><span>${icon('phase', 16)} Osvětlení</span><div class="illumination-track"><i id="illumination-bar"></i></div><b id="illumination"></b></div>`}
    <div class="card-bottom rise-set">
      <span>${icon('rise', 16)} Východ <b id="${isSun ? 'rise' : 'moonrise'}"></b></span><i></i>
      <span>${icon('set', 16)} Západ <b id="${isSun ? 'set' : 'moonset'}"></b></span>
    </div>
  </article>`
}

export function updateSkyPanels(sky: Sky, events: DayEvents) {
  for (const body of ['sun', 'moon'] as const) {
    const { elevation, azimuth } = sky[body]
    document.getElementById(body + '-visual')!.classList.toggle('below-horizon', elevation < 0)
    const label = angle(elevation, true)
    document.getElementById(body + '-az')!.textContent = angle(azimuth)
    document.getElementById(body + '-el')!.textContent = label
    const gauge = document.getElementById(body + '-gauge')!
    gauge.style.setProperty('--level', (90 - elevation) / 1.8 + '%')
    gauge.setAttribute('aria-label', `${names[body]}, elevace ${label}`)
    document.getElementById(body + '-needle')!.textContent = label
  }
  const twilight = sky.sun.azimuth < 180 ? 'Občanský rozbřesk' : 'Občanský soumrak'
  document.getElementById('sun-status')!.textContent = sky.sun.elevation >= 0 ? 'Nad obzorem' : sky.sun.elevation >= -6 ? twilight : 'Pod obzorem'
  document.getElementById('moon-status')!.textContent = sky.moon.phaseName
  document.getElementById('rise')!.textContent = utcTime(events.sunrise)
  document.getElementById('set')!.textContent = utcTime(events.sunset)
  document.getElementById('moonrise')!.textContent = utcTime(events.moonrise)
  document.getElementById('moonset')!.textContent = utcTime(events.moonset)
  document.getElementById('illumination')!.textContent = formatNumber.format(sky.moon.illumination) + ' %'
  document.getElementById('illumination-bar')!.style.width = sky.moon.illumination + '%'
  document.getElementById('lunar-shadow')!.setAttribute('d', lunarShadowPath(sky.moon.phase))
  document.getElementById('twilight-band')!.title = `Občanský rozbřesk ${utcTime(events.dawn)} UTC · Konec občanského soumraku ${utcTime(events.dusk)} UTC`
}
