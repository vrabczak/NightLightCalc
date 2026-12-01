import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

// USNO Circular 171, Figure 3: 1987-05-11 22:15 UT, 58° N, 4° W.
// https://archive.org/details/DTIC_ADA182110/page/n14/mode/1up
// The printed Sun, Moon and total are 0.0278, 0.0317 and 0.0600 lux.
// Multiply by 1000 and round to two significant digits for the display.
// OVC uses the report's average-cloud divisor of 3 for the whole sky.
const observations = [
  { cover: 'SKC', sun: '28\u00a0mlx', moon: '32\u00a0mlx', total: '60\u00a0mlx' },
  { cover: 'OVC', sun: '9,3\u00a0mlx', moon: '11\u00a0mlx', total: '20\u00a0mlx' },
]

async function assertVisibleText(locator, expected) {
  await locator.waitFor({ state: 'visible' })
  assert.equal(await locator.innerText(), expected, locator.toString())
}

test('map, table and chart show the USNO Figure 3 illuminance in millilux', { timeout: 60_000 }, async t => {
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
  const context = await browser.newContext({
    geolocation: { latitude: 58, longitude: -4 },
    permissions: ['geolocation'],
  })
  const origin = server.resolvedUrls.local[0]
  await context.route('**/*', route =>
    new URL(route.request().url()).origin === new URL(origin).origin ? route.continue() : route.abort())
  const page = await context.newPage()
  page.setDefaultTimeout(10_000)
  // The graph uses the middle of the 48-hour interval to choose its night.
  await page.clock.setFixedTime(new Date('1987-05-10T22:15:00Z'))
  await page.goto(origin)
  await page.getByRole('button', { name: 'Moje poloha' }).click()
  await page.getByText('Vybrané místo', { exact: true }).waitFor()
  assert.equal(await page.locator('#coordinates').textContent(), '58.0000° N, 4.0000° W')
  await page.locator('#time-slider').evaluate(slider => {
    slider.value = '1440'
    slider.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const map = page.locator('.map-light')
  await map.locator('summary').click()
  const table = page.locator('.dt-light')
  const chart = page.getByRole('tabpanel', { name: 'Graf' })
  for (const { cover, sun, moon, total } of observations) {
    await page.getByRole('tab', { name: 'Mapa' }).click()
    await page.getByRole('tabpanel', { name: 'Mapa' }).getByRole('combobox').selectOption(cover)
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
