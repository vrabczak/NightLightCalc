import { chromium } from 'playwright-core'
import { createServer } from 'vite'

export async function openTestPage(t, contextOptions = {}) {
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
