import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

// USNO Circular 171, Figure 3: 1987-05-11 22:15 UT, 58° N, 4° W.
// https://archive.org/details/DTIC_ADA182110/page/n14/mode/1up
// With SunCalc 2 geometry the total is 60.54 mlx (original: 60.0 mlx).
// OVC uses the report's average-cloud divisor of 3 for the whole sky.
const observations = [
  { cover: 'SKC', sun: '29\u00a0mlx', moon: '32\u00a0mlx', total: '61\u00a0mlx' },
  { cover: 'OVC', sun: '9,5\u00a0mlx', moon: '11\u00a0mlx', total: '20\u00a0mlx' },
]

async function assertVisibleText(locator, expected) {
  await locator.waitFor({ state: 'visible' })
  assert.equal(await locator.innerText(), expected, locator.toString())
}

async function openTestPage(t, contextOptions = {}) {
  const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
  let browser
  t.after(async () => {
    try {
      await browser?.close()
    } finally {
      await server.close()
    }
  })
  await server.listen()
  browser = await chromium.launch({ channel: 'chrome' })
  const context = await browser.newContext(contextOptions)
  const origin = server.resolvedUrls.local[0]
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(origin).origin ? route.continue() : route.abort())
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  return { page, origin }
}

test('timeline spans UTC midnight to the following noon with the current minute selected on load', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t, { timezoneId: 'Europe/Prague' })
  await page.clock.setFixedTime(new Date('2026-12-31T23:47:52Z'))
  await page.goto(origin)
  const slider = page.locator('#time-slider')
  const hour = page.locator('#selected-hour')
  const date = page.locator('#selected-date')
  await assertVisibleText(hour, '23:47')
  await assertVisibleText(date, '31. prosince 2026')
  assert.equal(await slider.inputValue(), String(23 * 60 + 47))

  await slider.press('Home')
  await assertVisibleText(hour, '00:00')
  await assertVisibleText(date, '31. prosince 2026')
  assert.equal(await page.locator('#prev').isDisabled(), true)
  await slider.press('End')
  await assertVisibleText(hour, '12:00')
  await assertVisibleText(date, '1. ledna 2027')
  assert.equal(await page.locator('#next').isDisabled(), true)

  await page.locator('#pick-date').click()
  const dialog = page.getByRole('dialog')
  await dialog.locator('[data-day="2026-12-30"]').click()
  await dialog.locator('input[type="time"]').fill('09:26')
  await dialog.getByRole('button', { name: 'Použít' }).click()
  await assertVisibleText(hour, '09:26')
  await assertVisibleText(date, '30. prosince 2026')
  assert.equal(await slider.inputValue(), String(9 * 60 + 26))
  await slider.press('End')
  await assertVisibleText(hour, '12:00')
  await assertVisibleText(date, '31. prosince 2026')
  await page.getByRole('button', { name: 'Nyní' }).click()
  await assertVisibleText(hour, '23:47')
  assert.equal(await slider.inputValue(), String(23 * 60 + 47))
})

test('mobile map details show moonrise and moonset for the selected UTC day', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t, { viewport: { width: 320, height: 640 }, timezoneId: 'Europe/Prague' })
  await page.clock.setFixedTime(new Date('2026-12-02T23:30:00Z'))
  await page.goto(origin)

  const map = page.getByRole('tabpanel', { name: 'Mapa' })
  await map.getByRole('button', { name: 'Podrobnosti' }).click()
  const moon = map.getByRole('article').filter({ has: page.getByRole('heading', { name: 'Měsíc', exact: true }) })
  const rise = moon.locator('#moonrise')
  const set = moon.locator('#moonset')
  await assertVisibleText(rise, '—')
  await assertVisibleText(set, '11:52')

  await page.locator('#time-slider').press('End')
  await assertVisibleText(rise, '00:38')
  await assertVisibleText(set, '12:06')
})

test('map, table and chart show the hybrid illuminance at the Figure 3 site and time', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t, {
    geolocation: { latitude: 58, longitude: -4 },
    permissions: ['geolocation'],
  })
  await page.clock.setFixedTime(new Date('1987-05-11T22:15:00Z'))
  await page.goto(origin)
  const firstDaylight = page.locator('#daylight-band > .daylight').first()
  await firstDaylight.waitFor({ state: 'visible' })
  const pragueDaylight = await firstDaylight.getAttribute('title')
  assert.equal(await page.getByRole('button', { name: 'Vrátit mapu na Prahu' }).count(), 0)
  await page.locator('.map-tools').getByRole('button', { name: 'Moje poloha' }).click()
  await page.getByText('Vybrané místo', { exact: true }).waitFor()
  assert.equal(await page.locator('#coordinates').textContent(), '58.0000° N, 4.0000° W')
  const localDaylight = await firstDaylight.getAttribute('title')
  assert.notEqual(localDaylight, pragueDaylight)
  assert.deepEqual(localDaylight.match(/\d{2}:\d{2}/g), [
    await page.locator('#rise').innerText(), await page.locator('#set').innerText(),
  ])
  const map = page.locator('.map-light')
  await map.locator('summary').click()
  const table = page.locator('.dt-light')
  const chart = page.getByRole('tabpanel', { name: 'Graf' })
  for (const { cover, sun, moon, total } of observations) {
    await page.getByRole('tab', { name: 'Mapa' }).click()
    await page.getByRole('tabpanel', { name: 'Mapa' }).getByRole('combobox', { name: 'Oblačnost' }).selectOption(cover)
    await assertVisibleText(map.locator('summary b'), total)
    for (const [label, expected] of [['Slunce', sun], ['Měsíc', moon]]) {
      const source = map.locator('dl div').filter({ has: page.getByText(label, { exact: true }) })
      await assertVisibleText(source.locator('dd'), expected)
    }

    await page.getByRole('tab', { name: 'Tabulka' }).click()
    for (const [label, expected] of [['Slunce', sun], ['Měsíc', moon], ['Celkem', total]]) {
      const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: label, exact: true }) })
      await assertVisibleText(row.getByRole('cell'), expected)
    }

    await page.getByRole('tab', { name: 'Graf' }).click()
    assert.equal(await chart.locator('.mc-time').getAttribute('datetime'), '1987-05-11T22:15:00.000Z')
    await assertVisibleText(chart.locator('.mc-light dd'), total)
  }
})

const pragueTilePath = '**/binary_tiles/2025/binary_tile_39_24.dat.gz'

function servePragueTile(route) {
  // A synthetic constant tile; 2 * 128 + 116 is the real encoded value for Prague.
  const tile = Buffer.alloc(600 * 600 + 1)
  tile[0] = 2
  tile[1] = 116
  return route.fulfill({ contentType: 'application/gzip', headers: { 'Access-Control-Allow-Origin': '*' }, body: gzipSync(tile) })
}

test('only the optimistic model adds city skyglow across the map, table and graph', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t)
  let requests = 0
  await page.route(pragueTilePath, route => {
    requests++
    return servePragueTile(route)
  })
  await page.clock.setFixedTime(new Date('2026-12-09T23:00:00Z'))
  await page.goto(origin)

  const map = page.getByRole('tabpanel', { name: 'Mapa' })
  const table = page.getByRole('tabpanel', { name: 'Tabulka' })
  const chart = page.getByRole('tabpanel', { name: 'Graf' })
  const mapModel = map.getByRole('combobox', { name: 'Model' })
  const chartModel = chart.getByRole('combobox', { name: 'Model' })
  assert.equal(await mapModel.inputValue(), 'pessimistic')
  await assertVisibleText(map.locator('.map-light summary b'), '0,50\u00a0mlx')
  assert.equal(requests, 0)

  await mapModel.selectOption({ label: 'optimistický' })
  await map.locator('.map-light summary b').filter({ hasText: '40\u00a0mlx' }).waitFor()
  assert.equal(await map.locator('img[src*="/image_tiles/tiles2025/"]').count(), 0)
  await page.getByRole('tab', { name: 'Tabulka' }).click()
  assert.equal(await table.getByRole('combobox', { name: 'Model' }).inputValue(), 'optimistic')
  await assertVisibleText(table.getByRole('row', { name: /Umělá světelná záře/ }).getByRole('cell'), '39\u00a0mlx')
  await assertVisibleText(table.getByRole('row', { name: /Celkem/ }).getByRole('cell'), '40\u00a0mlx')
  await page.getByRole('tab', { name: 'Graf' }).click()
  assert.equal(await chartModel.inputValue(), 'optimistic')
  await assertVisibleText(chart.locator('.mc-light dd'), '40\u00a0mlx')

  await chartModel.selectOption({ label: 'pesimistický' })
  await assertVisibleText(chart.locator('.mc-light dd'), '0,50\u00a0mlx')
  await page.getByRole('tab', { name: 'Mapa' }).click()
  assert.equal(await mapModel.inputValue(), 'pessimistic')
  await assertVisibleText(map.locator('.map-light summary b'), '0,50\u00a0mlx')
  assert.equal(requests, 1)
})

test('cloud base and city scenario update the optimistic skyglow across all three views', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t, { viewport: { width: 320, height: 640 } })
  let requests = 0
  await page.route(pragueTilePath, route => {
    requests++
    return servePragueTile(route)
  })
  await page.clock.setFixedTime(new Date('2026-12-09T23:00:00Z'))
  await page.goto(origin)

  const cover = page.getByRole('combobox', { name: 'Oblačnost' })
  const base = page.getByRole('spinbutton', { name: /Základna.*ft AGL/i })
  const scenario = page.getByRole('combobox', { name: /Scénář/ })
  const total = page.locator('.map-light summary b')
  await cover.selectOption('OVC')
  assert.equal(await base.count(), 0)
  await page.getByRole('combobox', { name: 'Model' }).selectOption('optimistic')
  // Kocifaj et al., Table 1. Outside the city at 2,000 ft the factor is 1.0192.
  await total.filter({ hasText: '40\u00a0mlx' }).waitFor()
  assert.equal(await base.inputValue(), '2000')
  assert.equal(await scenario.inputValue(), 'outside')
  assert.equal(await page.locator('#map-panel .skyglow-note [role="status"]').textContent(), '')
  assert.equal(await page.locator('.skyglow-note a:visible').count(), 0)
  await scenario.selectOption('center')
  await assertVisibleText(total, '560\u00a0mlx')

  await page.getByRole('tab', { name: 'Graf' }).click()
  const reading = page.locator('.mc-light dd')
  const curve = page.locator('.mc-curve.mc-light')
  await assertVisibleText(reading, '560\u00a0mlx')
  const original = await curve.getAttribute('points')
  await base.fill('5000')
  await base.blur()
  await assertVisibleText(reading, '330\u00a0mlx')
  assert.notEqual(await curve.getAttribute('points'), original)

  await page.getByRole('tab', { name: 'Tabulka' }).click()
  assert.equal(await base.inputValue(), '5000')
  const glow = page.getByRole('row', { name: /Umělá světelná záře/ }).getByRole('cell')
  await assertVisibleText(glow, '330\u00a0mlx')
  await scenario.selectOption('outside')
  await assertVisibleText(glow, '110\u00a0mlx')

  await page.getByRole('tab', { name: 'Mapa' }).click()
  assert.equal(await base.inputValue(), '5000')
  assert.equal(await scenario.inputValue(), 'outside')
  await assertVisibleText(total, '110\u00a0mlx')
  await base.fill('500')
  await base.press('Enter')
  await assertVisibleText(total, '16\u00a0mlx')
  await page.getByText(/mezní výška studie 300 m/).filter({ visible: true }).waitFor()
  await base.fill('')
  await base.blur()
  assert.equal(await base.inputValue(), '500')
  await cover.selectOption('SKC')
  assert.equal(await base.count(), 0)
  await assertVisibleText(total, '40\u00a0mlx')
  assert.equal(requests, 1)
})

test('going offline resets every model selector even with a cached atlas tile', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t)
  await page.route(pragueTilePath, servePragueTile)
  await page.clock.setFixedTime(new Date('2026-12-09T23:00:00Z'))
  await page.goto(origin)
  const map = page.getByRole('tabpanel', { name: 'Mapa' })
  const model = map.getByRole('combobox', { name: 'Model' })
  const total = map.locator('[data-light="total"]')
  await model.selectOption('optimistic')
  await total.filter({ hasText: '40\u00a0mlx' }).waitFor()
  await map.locator('.map-light summary').click()

  const selectors = await page.locator('.model-control select').all()
  assert.equal(selectors.length, 3)
  for (const offline of [true, false]) {
    await page.context().setOffline(offline)
    await page.locator('#network').filter({ hasText: offline ? 'Offline' : 'Online' }).waitFor()
    for (const select of selectors) {
      assert.equal(await select.inputValue(), 'pessimistic')
      assert.equal(await select.locator('option[value="optimistic"]').isDisabled(), offline)
    }
    await assertVisibleText(map.locator('[data-light="stars"]'), '0,14\u00a0mlx')
    await assertVisibleText(map.locator('[data-light="otherBackground"]'), '0,36\u00a0mlx')
    await assertVisibleText(total, '0,50\u00a0mlx')
  }
  await model.selectOption('optimistic')
  await total.filter({ hasText: '40\u00a0mlx' }).waitFor()
})

test('a late atlas response cannot restore the optimistic model after going offline', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t)
  const tile = Promise.withResolvers()
  await page.route(pragueTilePath, route => tile.resolve(route))
  await page.clock.setFixedTime(new Date('2026-12-09T23:00:00Z'))
  await page.goto(origin)
  const model = page.getByRole('combobox', { name: 'Model' })
  const total = page.locator('.map-light summary b')
  await model.selectOption('optimistic')
  const request = await tile.promise
  await assertVisibleText(total, '1,2\u00a0mlx')
  await page.context().setOffline(true)
  await page.locator('#network.offline').waitFor()
  await assertVisibleText(total, '0,50\u00a0mlx')
  await page.context().setOffline(false)
  await page.locator('#network:not(.offline)').waitFor()
  await servePragueTile(request)
  await page.waitForLoadState('networkidle')
  assert.equal(await model.inputValue(), 'pessimistic')
  await assertVisibleText(total, '0,50\u00a0mlx')
})

test('optimistic stars and sky follow the selected UTC date and time even without atlas data', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t, { timezoneId: 'Europe/Prague' })
  await page.clock.setFixedTime(new Date('2026-12-09T23:00:00Z'))
  await page.goto(origin)
  const map = page.getByRole('tabpanel', { name: 'Mapa' })
  const table = page.getByRole('tabpanel', { name: 'Tabulka' })
  const chart = page.getByRole('tabpanel', { name: 'Graf' })
  const model = map.getByRole('combobox', { name: 'Model' })
  const stars = map.locator('[data-light="stars"]')
  const background = map.locator('[data-light="otherBackground"]')
  const total = map.locator('[data-light="total"]')
  await model.selectOption('optimistic')
  // openTestPage blocks the atlas. Wait for the failed fetch to settle.
  await map.getByRole('button', { name: 'Zkusit znovu' }).waitFor()
  await map.locator('.map-light summary').click()
  await assertVisibleText(map.locator('[data-light="artificialSkyglow"]'), '—')
  const winterStars = await stars.innerText()
  const winterBackground = await background.innerText()
  const winterTotal = await total.innerText()
  assert.notEqual(winterTotal, '0,50\u00a0mlx')

  await page.getByRole('tab', { name: 'Tabulka' }).click()
  await assertVisibleText(table.getByRole('row', { name: /Hvězdy/ }).getByRole('cell'), winterStars)
  await assertVisibleText(table.getByRole('row', { name: /Ostatní pozadí oblohy/ }).getByRole('cell'), winterBackground)
  await assertVisibleText(table.getByRole('row', { name: /Přirozené světlo celkem/ }).getByRole('cell'), winterTotal)
  await page.getByRole('tab', { name: 'Graf' }).click()
  await assertVisibleText(chart.locator('.mc-light dd'), winterTotal)
  const curve = chart.locator('.mc-curve.mc-light')
  const optimisticCurve = await curve.getAttribute('points')
  await chart.getByRole('combobox', { name: 'Model' }).selectOption('pessimistic')
  await assertVisibleText(chart.locator('.mc-light dd'), '0,50\u00a0mlx')
  assert.notEqual(await curve.getAttribute('points'), optimisticCurve)

  await page.getByRole('tab', { name: 'Mapa' }).click()
  await assertVisibleText(stars, '0,14\u00a0mlx')
  await assertVisibleText(background, '0,36\u00a0mlx')
  await model.selectOption('optimistic')
  await page.locator('#pick-date').click()
  const dialog = page.getByRole('dialog')
  for (let month = 0; month < 3; month++) await dialog.getByRole('button', { name: 'Další měsíc' }).click()
  await dialog.locator('[data-day="2027-03-09"]').click()
  await dialog.getByRole('button', { name: 'Použít' }).click()
  const springStars = await stars.innerText()
  const springBackground = await background.innerText()
  assert.notEqual(springStars, winterStars)
  assert.notEqual(springBackground, winterBackground)
  await page.locator('#time-slider').fill(String(19 * 60))
  assert.notDeepEqual([await stars.innerText(), await background.innerText()], [springStars, springBackground])
})

test('mobile map changes basemaps and shows the atlas independently of illuminance', { timeout: 60_000 }, async t => {
  const { page, origin } = await openTestPage(t, { viewport: { width: 320, height: 640 }, hasTouch: true })
  const tile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="green"/></svg>'
  const serveTile = route => route.fulfill({
    contentType: 'image/svg+xml',
    headers: { 'Access-Control-Allow-Origin': '*' },
    body: tile,
  })
  await page.route('https://tile.openstreetmap.org/**', serveTile)
  await page.route('https://djlorenz.github.io/astronomy/image_tiles/tiles2025/**', serveTile)
  const requested = []
  page.on('request', request => requested.push(request.url()))
  await page.clock.setFixedTime(new Date('2026-12-08T23:00:00Z'))
  await page.goto(origin)

  const panel = page.getByRole('tabpanel', { name: 'Mapa' })
  const layers = panel.getByTitle('Podklady a vrstvy mapy', { exact: true })
  const cloud = panel.getByRole('combobox', { name: 'Oblačnost' })
  const model = panel.getByRole('combobox', { name: 'Model' })
  const coordinates = await page.locator('#coordinates').innerText()
  const total = panel.locator('.map-light summary b')
  const natural = await total.innerText()
  const frame = await page.locator('#map').boundingBox()
  const button = await layers.boundingBox()
  const selector = await cloud.boundingBox()
  const modelBox = await model.boundingBox()
  assert.ok(modelBox.x >= frame.x && modelBox.x + modelBox.width <= selector.x, 'model selector fits to the left of the cloud selector')
  assert.ok(button.x >= selector.x + selector.width && button.y < frame.y + 24, 'layer picker fits at the top right of the cloud selector')
  assert.ok(button.x + button.width <= frame.x + frame.width + 1, 'layer picker is inside the map')
  assert.equal(requested.some(url => url.includes('/image_tiles/')), false)

  await layers.tap()
  const atlas = panel.getByRole('checkbox', { name: 'Lorenzův atlas 2025' })
  const dark = panel.getByRole('radio', { name: 'Tmavá mapa' })
  const osm = panel.getByRole('radio', { name: 'OpenStreetMap' })
  const atlasTiles = panel.locator('img[src*="/image_tiles/tiles2025/"]')
  const osmTiles = panel.locator('img[src^="https://tile.openstreetmap.org/"]')
  assert.equal(await dark.isChecked(), true)
  assert.equal(await atlas.isChecked(), false)
  await atlas.check()
  await atlasTiles.first().waitFor({ state: 'visible' })
  const opacity = await atlasTiles.first().evaluate(img => Number(getComputedStyle(img.closest('.leaflet-layer')).opacity))
  assert.ok(opacity > 0 && opacity < 1, 'the atlas lets the basemap show through')
  assert.ok(requested.some(url => url.endsWith('/tiles2025/tile_6_34_21.png')), 'requests the atlas tile covering Prague')
  await osm.check()
  await osmTiles.first().waitFor({ state: 'visible' })
  assert.equal(await atlas.isChecked(), true)
  assert.equal(await atlasTiles.first().isVisible(), true)
  await atlas.uncheck()
  await atlasTiles.first().waitFor({ state: 'detached' })
  assert.equal(await osm.isChecked(), true)
  assert.equal(await osmTiles.first().isVisible(), true)
  await dark.check()
  await osmTiles.first().waitFor({ state: 'detached' })
  await panel.locator('canvas.leaflet-tile').first().waitFor({ state: 'visible' })
  assert.equal(await model.inputValue(), 'pessimistic')
  assert.equal(requested.some(url => url.includes('/binary_tiles/')), false)
  assert.equal(await total.innerText(), natural)
  assert.equal(await page.locator('#coordinates').innerText(), coordinates)
})
