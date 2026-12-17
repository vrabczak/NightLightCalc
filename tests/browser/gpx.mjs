import assert from 'node:assert/strict'
import test from 'node:test'
import { openTestPage } from './open-page.mjs'

async function openParser(t) {
  const { page, origin } = await openTestPage(t, { timezoneId: 'Europe/Prague' })
  await page.goto(origin)
  return xml => page.evaluate(async xml => (await import('/src/gpx.ts')).parseGpx(xml), xml)
}

test('Leaflet4Flight imports the route ETA independently of point extensions', async t => {
  const parse = await openParser(t)
  const route = await parse(`<?xml version="1.0" encoding="UTF-8"?>
    <gpx version="1.1" creator="Leaflet4Flight">
      <rte><name>LeafletRoute</name>
        <rtept lat="50" lon="14"><name>A &amp; B</name><type>ACP</type>
          <extensions><gs>90</gs><delay flow="50" description="Hold">0.1</delay></extensions></rtept>
        <rtept lat="49.5" lon="15"><name>OB 1</name><extensions><gs>120</gs></extensions></rtept>
        <extensions><eta etartept="1">0</eta><date>2026-12-17</date></extensions>
      </rte>
    </gpx>`)
  const partial = await parse(`<gpx creator="Leaflet4Flight"><rte>
    <extensions><eta etartept="0">22.5</eta></extensions>
    <rtept lat="0" lon="0"/><rtept lat="1" lon="1"/>
  </rte></gpx>`)
  assert.equal(partial.points[1].speedKt, undefined)
  assert.equal(route.name, 'LeafletRoute')
  assert.deepEqual(route.eta, { hours: 0, index: 1 })
  assert.equal(route.date, '2026-12-17')
  assert.deepEqual(route.points.map(p => [p.name, p.lat, p.lng, p.speedKt, p.delayHours]), [
    ['A & B', 50, 14, 90, 0.1], ['OB 1', 49.5, 15, 120, 0],
  ])
})

test('GPX tracks preserve timestamps and only label endpoints and named points', async t => {
  const parse = await openParser(t)
  const track = await parse(`<g:gpx xmlns:g="http://www.topografix.com/GPX/1/1">
    <g:trk><g:trkseg>
      <g:trkpt lat="0" lon="0"><g:time>2026-01-01T00:15:00+01:00</g:time></g:trkpt>
      <g:trkpt lat="1" lon="2"/><g:trkpt lat="2" lon="3"><g:name>OB</g:name></g:trkpt>
      <g:trkpt lat="3" lon="4"/>
    </g:trkseg></g:trk></g:gpx>`)
  assert.equal(track.points[0].time, Date.parse('2025-12-31T23:15:00Z'))
  assert.deepEqual(track.points.map(p => p.name), ['Start', '', 'OB', 'Cíl'])
  const route = await parse('<gpx><wpt lat="1" lon="-1"/><wpt lat="0" lon="0"/></gpx>')
  assert.deepEqual(route.points.map(p => [p.name, p.lng]), [['1', -1], ['2', 0]])
  assert.equal(route.eta, undefined)
  assert.equal(route.points[0].time, undefined)
})

test('invalid or ambiguous GPX does not produce a partial route', async t => {
  const parse = await openParser(t)
  const pair = '<wpt lat="1" lon="1"/><wpt lat="2" lon="2"/>'
  for (const xml of [
    `<gpx>${pair}</broken>`, `<!DOCTYPE gpx><gpx>${pair}</gpx>`,
    `<gpx>${pair}<wpt lon="3"/></gpx>`, `<gpx>${pair}<wpt lat="91" lon="0"/></gpx>`,
    `<gpx>${pair}<wpt lat="0" lon="0"><time>2026-02-30T12:00:00Z</time></wpt></gpx>`,
    '<gpx><trk><trkseg><trkpt lat="0" lon="1"/></trkseg><trkseg><trkpt lat="0" lon="2"/></trkseg></trk></gpx>',
    '<gpx><rte><rtept lat="0" lon="1"/><rtept lat="0" lon="2"/><extensions><eta etartept="2">1</eta></extensions></rte></gpx>',
  ]) await assert.rejects(parse(xml), undefined, xml)
})
