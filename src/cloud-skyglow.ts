// Representative coverage in eighths of the sky for each METAR category.
export const cloudCoverOktas = { SKC: 0, FEW: 1.5, SCT: 3.5, BKN: 6, OVC: 8 } as const
export type CloudCover = keyof typeof cloudCoverOktas

// Kocifaj, Falchi & Kundracik (2025), Table 1, Žilina, AOD 0.1.
// E_v (horizontal illuminance), overcast / clear. These are ratios of the
// entire artificial component, including both reflection and screening.
// https://doi.org/10.1073/pnas.2508001122
const overcast = [
  { meters: 300,  center: 16.8, edge: 12.2, outside: 0.4 },
  { meters: 1000, center: 11.1, edge: 9.9,  outside: 1.8 },
  { meters: 2000, center: 5.8,  edge: 6.3,  outside: 3.9 },
  { meters: 4000, center: 2.6,  edge: 3.1,  outside: 5.0 },
] as const

export interface CloudLayer {
  readonly baseFt: number
  readonly scenario: 'center' | 'edge' | 'outside'
}

export const defaultCloudLayer: CloudLayer = { baseFt: 2000, scenario: 'outside' }

export function getCloudEffect(cover: CloudCover, { baseFt, scenario } = defaultCloudLayer) {
  if (cover === 'SKC') return { factor: 1, limitMeters: null }

  // Interpolate only between tabulated heights. Flag either limit for the UI.
  const feet = Number.isFinite(baseFt) && baseFt > 0 ? baseFt : defaultCloudLayer.baseFt
  const meters = feet * 0.3048
  const height = Math.max(overcast[0].meters, Math.min(overcast.at(-1)!.meters, meters))
  const upper = Math.max(1, overcast.findIndex(row => row.meters >= height))
  const low = overcast[upper - 1]
  const high = overcast[upper]
  const weight = (height - low.meters) / (high.meters - low.meters)
  const ratio = low[scenario] + weight * (high[scenario] - low[scenario])

  // Single-layer flux approximation, Zhang et al., Eq. 2, applied to the
  // artificial component. METAR coverage stands in for cloud fraction.
  // https://doi.org/10.1175/JAS-D-22-0219.1
  const covered = cloudCoverOktas[cover] / 8
  return { factor: (1 - covered) + covered * ratio, limitMeters: meters === height ? null : height }
}
