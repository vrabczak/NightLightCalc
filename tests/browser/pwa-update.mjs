import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { chromium } from 'playwright-core'
import { build, preview } from 'vite'

async function publish(outDir, release) {
  await build({
    logLevel: 'error',
    build: { outDir, emptyOutDir: true },
    plugins: [{
      name: 'test-release-marker',
      transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'test-release', content: release } }],
    }],
  })
}

function waitForRelease(page, release) {
  return page.locator(`meta[name="test-release"][content="${release}"]`).waitFor({ state: 'attached' })
}

test('ordinary page loads check the deployed release and cache a successful update for offline use', { timeout: 90_000 }, async t => {
  const outDir = await mkdtemp(join(tmpdir(), 'nightlightcalc-update-'))
  let server, browser
  t.after(async () => {
    await browser?.close()
    await server?.close()
    await rm(outDir, { recursive: true, force: true })
  })

  await publish(outDir, 'first')
  let checks = 0
  let rejectIcon = false
  let failedDownloads = 0
  server = await preview({
    logLevel: 'error',
    base: '/NightLightCalc/',
    build: { outDir },
    preview: { host: '127.0.0.1', port: 0, headers: { 'Cache-Control': 'max-age=3600' } },
    plugins: [{
      name: 'observe-deployment',
      configurePreviewServer({ middlewares }) {
        middlewares.use((request, response, next) => {
          if (request.url === '/NightLightCalc/sw.js') checks++
          if (rejectIcon && request.url === '/NightLightCalc/icons/maskable-512.png') {
            failedDownloads++
            response.writeHead(503).end()
          } else next()
        })
      },
    }],
  })
  const url = server.resolvedUrls.local[0]

  browser = await chromium.launch({
    channel: 'chrome',
    args: ['--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'],
  })
  const context = await browser.newContext()
  context.setDefaultTimeout(15_000)
  const original = await context.newPage()
  await original.goto(url)
  await waitForRelease(original, 'first')
  await original.waitForFunction(() => !!navigator.serviceWorker.controller)

  const page = await context.newPage()
  const initialChecks = checks
  await page.goto(url)
  await waitForRelease(page, 'first')
  await t.waitFor(() => assert.ok(checks > initialChecks, 'a new visit checks even when the release is current'), { timeout: 10_000 })

  await page.goto('about:blank')
  await publish(outDir, 'second')
  rejectIcon = true
  await page.goto(url)
  await t.waitFor(() => assert.ok(failedDownloads > 0, 'the update attempted to cache the missing icon'), { timeout: 10_000 })
  await page.waitForFunction(async () => !(await navigator.serviceWorker.getRegistration()).installing)
  await context.setOffline(true)
  await page.reload()
  await waitForRelease(page, 'first')
  await page.getByRole('tab', { name: 'Mapa' }).waitFor()

  await page.goto('about:blank')
  rejectIcon = false
  await context.setOffline(false)
  await page.goto(url)
  await waitForRelease(page, 'second')
  await waitForRelease(original, 'first')

  await context.setOffline(true)
  await page.reload()
  await waitForRelease(page, 'second')
  await page.getByRole('tab', { name: 'Mapa' }).waitFor()
  const model = page.getByRole('combobox', { name: 'Model' })
  assert.equal(await model.inputValue(), 'pessimistic')
  assert.equal(await model.locator('option[value="optimistic"]').isDisabled(), true)
})
