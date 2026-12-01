import assert from 'node:assert/strict'
import test from 'node:test'
import { gzipSync } from 'node:zlib'
import { getLorenzLpi, isLorenzCoverage } from '../src/lorenz-atlas.ts'

const side = 600
const tileBytes = side * side + 1
const root = 'https://djlorenz.github.io/astronomy/binary_tiles/2025/'
const index = (code) => (Math.exp(0.0195 * code) - 1) * 5 / 195

test('reads signed row and column deltas at the Prague cell and its neighbours', async (t) => {
  // Synthetic tile, with the index 372 independently verified at the Prague
  // coordinate in the published 2025 atlas (binary_tile_39_24.dat.gz).
  const tile = new Int8Array(tileBytes)
  tile.set([2, 100]) // Southwest corner: 2 × 128 + 100 = 356.
  tile[1 + side] = 20
  tile[1 + 4 * side] = -13
  tile[1 + 9 * side] = 3 // Southwest corner of row 9: 366.
  const rowStart = 1 + 9 * side
  tile[rowStart + 1] = 4
  tile[rowStart + 531] = -3
  tile[rowStart + 532] = 5 // Prague: 366 + 4 − 3 + 5 = 372.
  tile[rowStart + 533] = -2
  const mock = t.mock.method(globalThis, 'fetch', async (url) => {
    assert.equal(url, root + 'binary_tile_39_24.dat.gz')
    return new Response(gzipSync(tile))
  })

  const positions = [[50.0755, 14.4378], [50.076, 14.438]]
  for (const lpi of await Promise.all(positions.map(([lat, lng]) => getLorenzLpi(lat, lng)))) {
    assert.ok(Math.abs(lpi - 36.22432173002862) < 1e-10)
  }
  assert.ok(Math.abs(await getLorenzLpi(50.0755, 14.429) - index(367)) < 1e-10)
  assert.ok(Math.abs(await getLorenzLpi(50.0755, 14.446) - index(370)) < 1e-10)
  assert.equal(mock.mock.callCount(), 1)
})

test('maps atlas boundaries, including the antimeridian and neighbouring tile edges', async (t) => {
  const urls = []
  t.mock.method(globalThis, 'fetch', async (url) => {
    urls.push(url.slice(root.length))
    const tile = new Int8Array(tileBytes)
    tile[1 + (side - 1) * side] = 100
    tile[tile.length - 1] = -3
    return new Response(tile)
  })
  assert.equal(await getLorenzLpi(-65, -180), 0)
  assert.equal(await getLorenzLpi(-65, 180), 0)
  assert.equal(await getLorenzLpi(-65, 540), 0)
  assert.ok(Math.abs(await getLorenzLpi(74.999999, 179.999999) - index(97)) < 1e-12)
  assert.ok(Math.abs(await getLorenzLpi(-60.000001, -175.000001) - index(97)) < 1e-12)
  assert.equal(await getLorenzLpi(-60, -175), 0)
  assert.deepEqual(urls, ['binary_tile_1_1.dat.gz', 'binary_tile_72_28.dat.gz', 'binary_tile_2_2.dat.gz'])
})

test('rejects polar locations and invalid coordinates before fetching', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', () => { throw new Error('Unexpected request') })
  assert.equal(isLorenzCoverage(-65), true)
  for (const lat of [-90, -65.01, 75, 90, Infinity, NaN]) {
    assert.equal(isLorenzCoverage(lat), false)
    await assert.rejects(getLorenzLpi(lat, 0), RangeError)
  }
  await assert.rejects(getLorenzLpi(50, NaN), RangeError)
  assert.equal(mock.mock.callCount(), 0)
})

test('retries temporary errors once and allows a later fetch after damaged or missing data', async (t) => {
  const responses = [
    new Response(null, { status: 404 }),
    new Response(gzipSync(new Uint8Array(32))),
    new Response(null, { status: 503 }),
    new TypeError('Network interrupted'),
    new Response(new Uint8Array(tileBytes)),
  ]
  const mock = t.mock.method(globalThis, 'fetch', async () => {
    const next = responses.shift()
    if (next instanceof Error) throw next
    return next
  })
  await assert.rejects(getLorenzLpi(0, 0), /404/)
  assert.equal(mock.mock.callCount(), 1)
  await assert.rejects(getLorenzLpi(0, 0), /size/)
  assert.equal(mock.mock.callCount(), 2)
  await assert.rejects(getLorenzLpi(0, 0), /Network interrupted/)
  assert.equal(mock.mock.callCount(), 4)
  assert.equal(await getLorenzLpi(0, 0), 0)
  assert.equal(mock.mock.callCount(), 5)
})

test('keeps only the four most recently used tiles', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => new Response(new Uint8Array(tileBytes)))
  for (const lon of [0, 5, 10, 15, 0, 20, 0]) await getLorenzLpi(15, lon)
  assert.equal(mock.mock.callCount(), 5)
  await getLorenzLpi(15, 5)
  assert.equal(mock.mock.callCount(), 6)
})
