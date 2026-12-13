// GAMBONS web approximation: half the optical depth accounts for scattered
// light. At 550 nm use 0.10 for Rayleigh scattering and 0.05 for a clean
// aerosol column at sea level. https://arxiv.org/pdf/2408.17371#page=7
const effectiveDepth = 0.5 * (0.10 + 0.05)

/** Project a patch onto the horizontal plane and attenuate its light along the slant path. */
export function horizontalWeight(sinAltitude: number): number {
  return sinAltitude > 0 ? sinAltitude * Math.exp(-effectiveDepth / sinAltitude) : 0
}
