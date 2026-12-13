import assert from 'node:assert/strict'
import test from 'node:test'
import { getSky } from '../src/astronomy.ts'
import { getIlluminance } from '../src/illuminance.ts'

const prague = [new Date('2026-12-09T23:00Z'), 50.0755, 14.4378]

test('overcast ratios use horizontal illuminance in Kocifaj et al., Table 1, AOD 0.1', () => {
  // https://doi.org/10.1073/pnas.2508001122 — the L_v columns refer to the zenith.
  for (const [scenario, ratios] of Object.entries({
    center: [16.8, 11.1, 5.8, 2.6],
    edge: [12.2, 9.9, 6.3, 3.1],
    outside: [0.4, 1.8, 3.9, 5.0],
  })) {
    for (const [index, meters] of [300, 1000, 2000, 4000].entries()) {
      const layer = { baseFt: meters / 0.3048, scenario }
      const light = getIlluminance(...prague, 'OVC', 1, 'optimistic', layer)
      assert.ok(Math.abs(light.artificialSkyglow - ratios[index]) < 1e-12, `${scenario} at ${meters} m`)
      assert.deepEqual(getSky(...prague, 'OVC', 1, 'optimistic', layer).illuminance, light)
    }
  }
})

test('the default outside-city scenario at 2000 ft AGL scales only the artificial component', () => {
  // Interpolation between 300 and 1000 m. Zhang et al. Eq. 2 for a single layer.
  const overcast = 0.4 + (1.8 - 0.4) * (609.6 - 300) / 700
  for (const [cover, fraction] of Object.entries({ SKC: 0, FEW: 1.5 / 8, SCT: 3.5 / 8, BKN: 6 / 8, OVC: 1 })) {
    const natural = getIlluminance(...prague, cover, 0, 'optimistic')
    const light = getIlluminance(...prague, cover, 39.1, 'optimistic')
    const expected = (1 - fraction) * 39.1 + fraction * 39.1 * overcast
    assert.ok(Math.abs(light.artificialSkyglow - expected) < 1e-12)
    assert.ok(Math.abs(light.total - natural.total - expected) < 1e-12)
    assert.deepEqual(light, { ...natural, artificialSkyglow: light.artificialSkyglow, total: light.total })
  }
})

test('no extrapolation beyond the published heights, no effect on clear skies or the pessimistic model', () => {
  for (const [baseFt, ratio] of [[500, 0.4], [15000, 5]]) {
    const layer = { baseFt, scenario: 'outside' }
    const cloudy = getIlluminance(...prague, 'OVC', 1, 'optimistic', layer)
    assert.equal(cloudy.artificialSkyglow, ratio)
    assert.equal(getIlluminance(...prague, 'SKC', 1, 'optimistic', layer).artificialSkyglow, 1)
    assert.equal(getIlluminance(...prague, 'OVC', 1, 'pessimistic', layer).artificialSkyglow, 1)
    assert.equal(getIlluminance(...prague, 'OVC', 0, 'optimistic', layer).artificialSkyglow, 0)
  }
})
