import type { CloudCover, Illuminance, IlluminanceModel } from './illuminance'
import { defaultCloudLayer } from './cloud-skyglow.ts'
import { LORENZ_ATLAS_YEAR } from './lorenz-atlas.ts'

const cloudCoverRanges = { SKC: '0', FEW: '1–2', SCT: '3–4', BKN: '5–7', OVC: '8' } satisfies Record<CloudCover, string>

export const lightingControls = `<div class="lighting-controls"><label class="model-control"><span>Model</span>
  <select title="Pesimistický model používá za jasna pevné pozadí 0,50 mlx. Optimistický model vyžaduje připojení, počítá světlo hvězd a oblohy podle místa a času a přičítá záři měst včetně odrazu od oblaků.">
    <option value="pessimistic">pesimistický</option>
    <option value="optimistic">optimistický</option>
  </select>
</label><label class="cloud-control"><span>Oblačnost</span>
  <select>${Object.entries(cloudCoverRanges).map(([code, oktas]) =>
    `<option value="${code}">${code} (${oktas}/8)</option>`).join('')}</select>
</label></div>`

export type SkyglowReading =
  | { status: 'off' | 'loading' | 'outside' | 'error'; millilux?: undefined }
  | { status: 'ready'; millilux: number }

export function selectedModel(reading: SkyglowReading): IlluminanceModel {
  return reading.status === 'off' ? 'pessimistic' : 'optimistic'
}

export const skyglowNote = `<div class="skyglow-note" hidden>
  <div class="lighting-controls cloud-layer" hidden>
    <label title="Výška základny oblačnosti ve stopách nad zemí"><span>Základna</span>
      <input type="number" inputmode="numeric" min="1" required value="${defaultCloudLayer.baseFt}"> ft AGL
    </label>
    <label title="Poloha vůči městu ve studii pro Žilinu. Za městem znamená jeden průměr města od okraje."><span>Scénář</span>
      <select>
        <option value="center">centrum města</option>
        <option value="edge">okraj města</option>
        <option value="outside">za městem</option>
      </select>
    </label>
  </div>
  <span role="status"></span> <button type="button" class="skyglow-retry" hidden>Zkusit znovu</button>
  <a class="atlas-link" href="https://djlorenz.github.io/astronomy/lp/" target="_blank" rel="noopener noreferrer">Atlas Davida Lorenze (${LORENZ_ATLAS_YEAR})</a>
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

const decimal = new Intl.NumberFormat('cs-CZ', { minimumSignificantDigits: 2, maximumSignificantDigits: 2 })
const hundredths = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function formatIlluminance(millilux: number, keepMillilux = false): string {
  if (millilux < 0.01) return '0\u00a0mlx'
  const inLux = !keepMillilux && millilux >= 1000
  const value = inLux ? millilux / 1000 : millilux
  const formatter = millilux < 0.1 ? hundredths : decimal
  return `${formatter.format(value)}\u00a0${inLux ? 'lx' : 'mlx'}`
}

// A linear first millilux includes zero and joins the logarithmic range at 1.
export function lightCoordinate(value: number) {
  return value <= 1 ? value : 1 + Math.log(value)
}
