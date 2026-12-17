import assert from 'node:assert/strict'
import test from 'node:test'
import { openTestPage } from './open-page.mjs'

async function openRoute(t, options = {}) {
  const { page, origin } = await openTestPage(t, { timezoneId: 'Europe/Prague', ...options })
  await page.goto(origin)
  await page.getByRole('tab', { name: 'Trať' }).click()
  assert.equal(await page.locator('#timeline').isVisible(), false)
  const panel = page.locator('#route-panel')
  const upload = xml => panel.locator('input[type=file]').setInputFiles({
    name: 'flight.gpx', mimeType: 'application/gpx+xml', buffer: Buffer.from(xml),
  })
  const curve = panel.locator('.mc-curves:has(.mc-curve.mc-light)')
  const when = () => panel.locator('#route-when').getAttribute('datetime')
  return { page, panel, upload, curve, when }
}

test('untimed legs require takeoff and use the editable average GS only where missing', async t => {
  const { panel, upload, curve, when } = await openRoute(t)
  await upload(`<gpx version="1.1"><rte>
    <rtept lat="0" lon="0"><name>Start</name></rtept>
    <rtept lat="0" lon="1"><name>OB 1</name></rtept>
    <rtept lat="0" lon="2"><name>Cíl</name><extensions><gs>150</gs></extensions></rtept>
  </rte></gpx>`)
  const speed = panel.locator('#route-speed')
  await speed.waitFor()
  assert.equal(await speed.inputValue(), '100')
  const time = panel.locator('input[type=time]')
  assert.equal(await time.inputValue(), '')
  assert.equal(await curve.isVisible(), false)
  await panel.locator('input[type=date]').fill('2026-12-31')
  await time.fill('23:45:00')
  const start = Date.parse('2026-12-31T23:45:00Z')
  const degreeNm = 6371000 * Math.PI / 180 / 1852
  await panel.locator('.mc-probe').press('End')
  for (const gs of [100, 200]) {
    if (gs !== 100) await speed.fill(String(gs))
    await curve.waitFor()
    const arrival = start + degreeNm * (1 / gs + 1 / 150) * 3600000
    assert.ok(Math.abs(Date.parse(await when()) - arrival) < 1000)
    assert.match(await panel.locator('#route-distance').innerText(), /120.*NM.*222.*km/)
  }
  await speed.fill('')
  await curve.waitFor({ state: 'hidden' })
  await speed.fill('0')
  await curve.waitFor({ state: 'hidden' })
  await speed.fill('100')
  await curve.waitFor()
  await time.fill('')
  await curve.waitFor({ state: 'hidden' })
})

test('Leaflet4Flight fills UTC takeoff and the mobile distance graph follows the selected point', async t => {
  const { page, panel, upload, curve, when } = await openRoute(t, { viewport: { width: 320, height: 640 } })
  await upload(`<gpx version="1.1" creator="Leaflet4Flight"><rte><name>LeafletRoute</name>
    <rtept lat="58" lon="-4"><name>Start</name><extensions><gs>100</gs><delay>0</delay></extensions></rtept>
    <rtept lat="58" lon="-3"><name>A &amp; B</name><extensions><gs>120</gs></extensions></rtept>
    <rtept lat="58" lon="-1"><name>Cíl</name><extensions><gs>140</gs></extensions></rtept>
    <extensions><eta etartept="0">22.25</eta><date>1987-05-11</date></extensions>
  </rte></gpx>`)
  await curve.waitFor()
  assert.equal(await panel.locator('#route-speed').isVisible(), false)
  assert.equal(await panel.locator('input[type=date]').inputValue(), '1987-05-11')
  assert.match(await panel.locator('input[type=time]').inputValue(), /^22:15(:00)?$/)
  const start = '1987-05-11T22:15:00.000Z'
  await panel.locator('.route-waypoints button').filter({ hasText: 'A & B' }).click()
  assert.ok(Date.parse(await when()) > Date.parse(start))
  await panel.locator('.mc-probe').press('Home')
  assert.equal(await when(), start)
  // Same site and instant as USNO Circular 171, Figure 3.
  assert.equal(await panel.locator('#route-light').innerText(), '61\u00a0mlx')
  await panel.getByRole('combobox', { name: 'Oblačnost' }).selectOption('OVC')
  assert.equal(await panel.locator('#route-light').innerText(), '20\u00a0mlx')
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await upload('<gpx><rte></gpx>')
  await curve.waitFor({ state: 'hidden' })
  await panel.locator('#route-message').filter({ hasText: /GPX/i }).waitFor()
  await page.getByRole('tab', { name: 'Graf' }).click()
  assert.equal(await page.locator('#timeline').isVisible(), true)
})

test('a timed track follows the local atlas tile and shifts with an edited takeoff', async t => {
  const { page, panel, upload, curve, when } = await openRoute(t)
  // Two adjacent tiles. Only the western one has artificial skyglow.
  await page.route('**/binary_tiles/2025/**', route => {
    const body = Buffer.alloc(600 * 600 + 1)
    if (route.request().url().endsWith('binary_tile_39_24.dat.gz')) body.set([2, 116])
    return route.fulfill({ body, headers: { 'Access-Control-Allow-Origin': '*' } })
  })
  await upload(`<gpx><trk><trkseg>
    <trkpt lat="50.0755" lon="14.4378"><time>2026-12-10T00:00:00+01:00</time></trkpt>
    <trkpt lat="50.1" lon="15.1"><time>2026-12-09T23:15:30Z</time></trkpt>
  </trkseg></trk></gpx>`)
  await curve.waitFor()
  assert.equal(await panel.locator('#route-speed').isVisible(), false)
  assert.equal(await when(), '2026-12-09T23:00:00.000Z')
  await panel.getByRole('combobox', { name: 'Model' }).selectOption('optimistic')
  const light = panel.locator('#route-light')
  await light.filter({ hasText: '40\u00a0mlx' }).waitFor()
  await panel.locator('.mc-probe').press('End')
  assert.equal(await when(), '2026-12-09T23:15:30.000Z')
  assert.notEqual(await light.innerText(), '40\u00a0mlx')
  await panel.locator('input[type=time]').fill('23:55')
  assert.equal(await when(), '2026-12-10T00:10:30.000Z')
  await page.context().setOffline(true)
  await light.filter({ hasText: '0,50\u00a0mlx' }).waitFor()
})
