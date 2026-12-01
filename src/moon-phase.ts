/** Shadow of the lunar disc in a 100 × 100 viewBox, waxing on the right. */
export function lunarShadowPath(phase: number): string {
  const curvature = Math.cos(2 * Math.PI * phase)
  const terminatorRadius = Math.round(50_000 * Math.abs(curvature)) / 1000
  const outerSweep = phase <= 0.5 ? 0 : 1
  const innerSweep = curvature >= 0 ? outerSweep : 1 - outerSweep
  return `M50 0 A50 50 0 0 ${outerSweep} 50 100 A${terminatorRadius} 50 0 0 ${innerSweep} 50 0Z`
}
