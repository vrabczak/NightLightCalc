import { utcTime } from './sky-panels'
import type { ObservationNight } from './observation-night'

export const minute = 60_000
export const shortDate = new Intl.DateTimeFormat('cs-CZ', { day: 'numeric', month: 'numeric', timeZone: 'UTC' })
export const stamp = (time: number) => shortDate.format(time) + ' ' + utcTime(new Date(time)) + ' UTC'

/** Probe UTC minutes and restore the timeline selection on leaving. */
export function bindChartProbe(
  probe: HTMLInputElement,
  limits: () => ObservationNight | null,
  inspect: (time: number) => void,
  restoreSelection: () => void,
) {
  probe.oninput = () => inspect(probe.valueAsNumber * minute)
  probe.onpointermove = event => {
    if (event.pointerType !== 'mouse' || event.buttons) return
    const night = limits()
    if (!night) return
    const rect = probe.getBoundingClientRect()
    const fraction = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width))
    const time = night.sunset + fraction * (night.sunrise - night.sunset)
    inspect(fraction === 0 || fraction === 1 ? time : Math.round(time / minute) * minute)
  }
  probe.onpointerleave = event => { if (event.pointerType === 'mouse') restoreSelection() }
  probe.onblur = restoreSelection
}
