import type { CloudCover } from './illuminance'

const cloudCoverRanges = { SKC: '0', FEW: '1–2', SCT: '3–4', BKN: '5–7', OVC: '8' } satisfies Record<CloudCover, string>

export const cloudCoverControl = `<label class="cloud-control">Oblačnost
  <select>${Object.entries(cloudCoverRanges).map(([code, oktas]) =>
    `<option value="${code}">${code} (${oktas}/8)</option>`).join('')}</select>
</label>`

export const lightSources = [
  ['sun', 'Slunce'],
  ['moon', 'Měsíc'],
  ['stars', 'Hvězdy'],
  ['otherBackground', 'Ostatní pozadí oblohy'],
  ['total', 'Celkem'],
] as const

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
