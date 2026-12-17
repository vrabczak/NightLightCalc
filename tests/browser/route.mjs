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
  const { page, panel, upload, curve, when } = await openRoute(t)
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
    assert.equal(await page.locator('#selected-hour').getAttribute('datetime'), await when())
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
  await page.getByRole('tab', { name: 'Mapa' }).click()
  assert.equal(await page.locator('#selected-hour').innerText(), '22:15')
  assert.equal(await page.locator('#map [data-light="total"]').innerText(), '20\u00a0mlx')
  await page.getByRole('tab', { name: 'Trať' }).click()
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await upload('<gpx><rte></gpx>')
  await curve.waitFor({ state: 'hidden' })
  await panel.locator('#route-message').filter({ hasText: /GPX/i }).waitFor()
  await page.getByRole('tab', { name: 'Mapa' }).click()
  assert.equal(await page.locator('#map .flight-path, #map .flight-aircraft').count(), 0)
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
  await page.getByRole('tab', { name: 'Mapa' }).click()
  const mapLight = page.locator('#map [data-light="total"]')
  await mapLight.filter({ hasText: '40\u00a0mlx' }).waitFor()
  await page.locator('#time-slider').fill('1396')
  await page.locator('#map .map-natural-only').waitFor({ state: 'hidden' })
  assert.notEqual(await mapLight.innerText(), '40\u00a0mlx')
  await page.getByRole('tab', { name: 'Trať' }).click()
  await panel.locator('.mc-probe').press('End')
  assert.equal(await when(), '2026-12-09T23:15:30.000Z')
  assert.notEqual(await light.innerText(), '40\u00a0mlx')
  await panel.locator('input[type=time]').fill('23:55')
  assert.equal(await when(), '2026-12-10T00:10:30.000Z')
  await page.getByRole('tab', { name: 'Mapa' }).click()
  assert.equal(await page.locator('#selected-hour').innerText(), '23:55')
  assert.equal(await page.locator('#coordinates').innerText(), '50.0755° N, 14.4378° E')
  await page.getByRole('tab', { name: 'Trať' }).click()
  await page.context().setOffline(true)
  await light.filter({ hasText: '0,50\u00a0mlx' }).waitFor()
})

async function assertAircraft(page, coordinates, bearing) {
  const aircraft = page.locator('#map .flight-aircraft')
  await aircraft.waitFor()
  assert.equal(await page.locator('#coordinates').textContent(), coordinates)
  assert.equal(await aircraft.locator('svg').evaluate(svg => svg.style.transform), `rotate(${bearing}deg)`)
  const map = await page.locator('#map').boundingBox()
  const plane = await aircraft.boundingBox()
  assert.ok(Math.abs(plane.x + plane.width / 2 - map.x - map.width / 2) <= 1, 'centered horizontally')
  assert.ok(Math.abs(plane.y + plane.height / 2 - map.y - map.height / 2) <= 1, 'centered vertically')
}

test('map follows the timed track through a turn and UTC midnight during scrubbing and playback', async t => {
  const { page, upload, curve } = await openRoute(t)
  await upload(`<gpx><trk><trkseg>
    <trkpt lat="0" lon="1"><time>2026-12-31T23:50:00Z</time></trkpt>
    <trkpt lat="0" lon="2"><time>2027-01-01T00:00:00Z</time></trkpt>
    <trkpt lat="1" lon="2"><time>2027-01-01T00:10:00Z</time></trkpt>
  </trkseg></trk></gpx>`)
  await curve.waitFor()
  await page.getByRole('tab', { name: 'Mapa' }).click()
  const slider = page.locator('#time-slider')
  assert.equal(await slider.inputValue(), '1430')
  await page.waitForFunction(() => document.querySelector('#map .flight-path')?.getTotalLength() > 0)
  await assertAircraft(page, '0.0000° N, 1.0000° E', 90)
  await page.locator('#zoom-in').click()
  await assertAircraft(page, '0.0000° N, 1.0000° E', 90)
  await slider.fill('1435')
  await assertAircraft(page, '0.0000° N, 1.5000° E', 90)
  await slider.fill('1445')
  assert.equal(await page.locator('#selected-date').innerText(), '1. ledna 2027')
  await assertAircraft(page, '0.5000° N, 2.0000° E', 0)
  await page.locator('#play').click()
  await page.locator('#coordinates').filter({ hasText: '1.0000° N, 2.0000° E' }).waitFor()
  await page.locator('#play').click()
  await assertAircraft(page, '1.0000° N, 2.0000° E', 0)
  await slider.press('Home')
  await assertAircraft(page, '0.0000° N, 1.0000° E', 90)
  await page.locator('#flight-start').click()
  assert.equal(await slider.inputValue(), '1430')
})

test('mobile map shows an untimed route, adds the aircraft with takeoff and clears both on removal', async t => {
  const { page, panel, upload, curve } = await openRoute(t, { viewport: { width: 320, height: 640 } })
  const map = page.getByRole('tab', { name: 'Mapa' })
  const route = page.getByRole('tab', { name: 'Trať' })
  await upload('<gpx><rte><rtept lat="50" lon="14"/><rtept lat="51" lon="14"/></rte></gpx>')
  await panel.locator('#route-speed').waitFor()
  await map.click()
  assert.equal(await page.locator('#map .flight-path').count(), 1)
  assert.equal(await page.locator('#map .flight-aircraft').count(), 0)
  await route.click()
  await panel.locator('input[type=time]').fill('03:15')
  await curve.waitFor()
  await map.click()
  assert.equal(await page.locator('#selected-hour').innerText(), '03:15')
  await assertAircraft(page, '50.0000° N, 14.0000° E', 0)
  await page.locator('#time-slider').fill('210')
  const flown = await page.locator('#coordinates').innerText()
  assert.match(flown, /^50\.4164° N/)
  await route.click()
  await panel.locator('#route-speed').fill('200')
  await map.click()
  assert.match(await page.locator('#coordinates').innerText(), /^50\.8328° N/)
  await route.click()
  await panel.locator('#clear-route').click()
  await map.click()
  await page.locator('#time-slider').press('End')
  assert.equal(await page.locator('#map .flight-path, #map .flight-aircraft').count(), 0)
})

test('zoom, manual panning and scrubbing keep the aircraft on the same side of the date line as the route', async t => {
  const { page, upload, curve } = await openRoute(t)
  await upload(`<gpx><rte>
    <rtept lat="0" lon="179"><time>2026-03-30T21:45:30Z</time></rtept>
    <rtept lat="0" lon="-179"><time>2026-03-30T22:45:30Z</time></rtept>
  </rte></gpx>`)
  await curve.waitFor()
  await page.getByRole('tab', { name: 'Mapa' }).click()
  assert.equal(await page.locator('#place').innerText(), 'Na trati')
  const slider = page.locator('#time-slider')
  await slider.fill('1350')
  for (let i = 0; i < 3; i++) await page.locator('#zoom-in').click()
  await assertAircraft(page, '0.0000° N, 179.5167° W', 90)
  const map = page.locator('#map')
  const box = await map.boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y - 45, { steps: 6 })
  await page.mouse.up()
  await page.locator('#map:not(.flight-centered)').waitFor()
  assert.ok(await map.locator('.flight-path').evaluate(path => path.getTotalLength() > 0))
  await slider.fill('1366')
  await assertAircraft(page, '0.0000° N, 179.0000° W', 90)
})

test('selecting a waypoint before opening the map sets the shared UTC timeline across midnight', async t => {
  const { page, panel, upload, curve, when } = await openRoute(t)
  await upload(`<gpx><rte>
    <rtept lat="0" lon="1"><time>2026-12-31T23:50:00Z</time></rtept>
    <rtept lat="0" lon="2"><name>OB 1</name><time>2027-01-01T00:02:35Z</time></rtept>
    <rtept lat="1" lon="2"><time>2027-01-01T00:10:00Z</time></rtept>
  </rte></gpx>`)
  await curve.waitFor()
  await panel.getByRole('button', { name: /OB 1/ }).click()
  const passage = '2027-01-01T00:02:35.000Z'
  assert.equal(await when(), passage)
  const slider = page.locator('#time-slider')
  const hour = page.locator('#selected-hour')
  assert.equal(await slider.inputValue(), '1442')
  await panel.locator('.mc-probe').hover({ position: { x: 10, y: 30 } })
  assert.notEqual(await when(), passage)
  assert.equal(await hour.getAttribute('datetime'), passage)
  await page.locator('#table-tab').click()
  assert.equal(await hour.innerText(), '00:02:35')
  assert.equal(await page.locator('#selected-date').innerText(), '1. ledna 2027')
  assert.equal(await page.locator('#coordinates').innerText(), '0.0000° N, 2.0000° E')
  await page.locator('#map-tab').click()
  await assertAircraft(page, '0.0000° N, 2.0000° E', 0)
  await slider.press('ArrowRight')
  assert.equal(await hour.innerText(), '00:03')
  await page.locator('#route-tab').click()
  assert.equal(await when(), passage)
  await page.locator('#map-tab').click()
  assert.equal(await hour.innerText(), '00:03')
  await page.locator('#route-tab').click()
  await panel.locator('.route-marker span').filter({ hasText: 'OB 1' }).click()
  await page.locator('#map-tab').click()
  assert.equal(await hour.getAttribute('datetime'), passage)
  await page.locator('#flight-start').click()
  assert.equal(await slider.inputValue(), '1430')
  await page.locator('#route-tab').click()
  await panel.locator('.route-grid .mc-tick span').last().click()
  assert.equal(await hour.getAttribute('datetime'), '2027-01-01T00:10:00.000Z')
})

test('touch and keyboard distance selections preserve seconds within the takeoff minute', async t => {
  const { page, panel, upload, curve, when } = await openRoute(t, { hasTouch: true, viewport: { width: 320, height: 640 } })
  await upload(`<gpx><trk><trkseg>
    <trkpt lat="0" lon="1"><time>2026-06-02T08:15:10Z</time></trkpt>
    <trkpt lat="0" lon="3"><time>2026-06-02T08:15:50Z</time></trkpt>
  </trkseg></trk></gpx>`)
  await curve.waitFor()
  const probe = panel.locator('.mc-probe')
  await probe.tap()
  const mid = await when()
  assert.ok(Math.abs(Date.parse(mid) - Date.parse('2026-06-02T08:15:30Z')) < 500)
  await page.locator('#map-tab').click()
  const hour = page.locator('#selected-hour')
  assert.equal(await hour.getAttribute('datetime'), mid)
  assert.match(await page.locator('#coordinates').innerText(), /1\.99\d+° E|2\.00\d+° E/)
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await page.locator('#route-tab').click()
  await probe.press('End')
  await page.locator('#map-tab').click()
  assert.equal(await hour.innerText(), '08:15:50')
  await assertAircraft(page, '0.0000° N, 3.0000° E', 90)
  await page.locator('#flight-start').click()
  assert.equal(await hour.innerText(), '08:15:10')
  await assertAircraft(page, '0.0000° N, 1.0000° E', 90)
})

test('a later passage outside the first 36 hours is reachable from the distance graph', async t => {
  const { page, panel, upload, curve, when } = await openRoute(t)
  await upload(`<gpx><trk><trkseg>
    <trkpt lat="0" lon="1"><time>2026-04-04T21:00:00Z</time></trkpt>
    <trkpt lat="0" lon="3"><time>2026-04-06T21:00:00Z</time></trkpt>
  </trkseg></trk></gpx>`)
  await curve.waitFor()
  await panel.locator('.mc-probe').click()
  const passage = await when()
  assert.ok(Math.abs(Date.parse(passage) - Date.parse('2026-04-05T21:00:00Z')) < 5 * 60_000)
  await page.locator('#chart-tab').click()
  assert.equal(await page.locator('#selected-hour').getAttribute('datetime'), passage)
  assert.equal(await page.locator('#start-day').innerText(), '5. dubna 2026')
  await page.locator('#map-tab').click()
  await page.locator('#flight-start').click()
  assert.equal(await page.locator('#start-day').innerText(), '4. dubna 2026')
})
