import type { CloudCover, Illuminance } from './illuminance'
import { LORENZ_ATLAS_YEAR } from './lorenz-atlas.ts'

const cloudCoverRanges = { SKC: '0', FEW: '1–2', SCT: '3–4', BKN: '5–7', OVC: '8' } satisfies Record<CloudCover, string>

export const lightingControls = `<div class="lighting-controls"><label class="cloud-control"><span>Oblačnost</span>
  <select>${Object.entries(cloudCoverRanges).map(([code, oktas]) =>
    `<option value="${code}">${code} (${oktas}/8)</option>`).join('')}</select>
</label><label class="skyglow-control" title="Přičíst odhad umělé světelné záře podle atlasu Davida Lorenze (${LORENZ_ATLAS_YEAR})">
  <input type="checkbox" aria-label="Započítat světelnou záři měst">Záře měst
</label></div>`

export type SkyglowReading =
  | { status: 'off' | 'loading' | 'outside' | 'error'; millilux?: undefined }
  | { status: 'ready'; millilux: number }

export const skyglowNote = `<div class="skyglow-note" hidden>
  <span role="status"></span> <button type="button" class="skyglow-retry" hidden>Zkusit znovu</button>
  <a href="https://djlorenz.github.io/astronomy/lp/" target="_blank" rel="noopener noreferrer">Atlas Davida Lorenze (${LORENZ_ATLAS_YEAR})</a>
</div>`

export function skyglowMissing(reading: SkyglowReading) {
  return reading.status !== 'off' && reading.status !== 'ready'
}

export const lightSources = [
  ['sun', 'Slunce'],
  ['moon', 'Měsíc'],
  ['stars', 'Hvězdy'],
  ['otherBackground', 'Ostatní pozadí oblohy'],
  ['artificialSkyglow', 'Umělá světelná záře'],
  ['total', 'Celkem'],
] as const

export function sourceReadout(key: keyof Illuminance, illuminance: Illuminance, skyglow: SkyglowReading) {
  return key === 'artificialSkyglow' && skyglowMissing(skyglow) ? '—' : formatIlluminance(illuminance[key])
}

const precision = { minimumSignificantDigits: 2, maximumSignificantDigits: 2 }
const decimal = new Intl.NumberFormat('cs-CZ', precision)
const scientific = new Intl.NumberFormat('cs-CZ', { ...precision, notation: 'scientific' })

export function formatIlluminance(millilux: number): string {
  const inLux = millilux >= 1000
  const value = inLux ? millilux / 1000 : millilux
  const formatter = value > 0 && value < 0.0001 ? scientific : decimal
  const number = value === 0 ? '0' : formatter.format(value)
  return `${number}\u00a0${inLux ? 'lx' : 'mlx'}`
}
