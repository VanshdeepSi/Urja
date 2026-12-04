// Point-cloud binary validation test suite
import { describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CLOUD_URLS, EXPECTED_FLOATS, FULL_POINTS, parseCloudBuffer } from '../src/gl/cloud/cloudLoader.ts'

describe('ember point clouds', () => {
  test('all 5 binary clouds contain 30,000 finite [x, y, z, brightness] tuples', () => {
    const publicRoot = resolve(import.meta.dirname, '..', 'public')
    for (const rel of CLOUD_URLS) {
      const buf = readFileSync(resolve(publicRoot, rel.slice(1)))
      const copy = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength)
      const data = parseCloudBuffer(copy)
      assert.equal(data.length, EXPECTED_FLOATS)
      assert.equal(data.length / 4, FULL_POINTS)
      for (let i = 0; i < data.length; i += 4) {
        const x = data[i], y = data[i + 1], z = data[i + 2], b = data[i + 3]
        assert.ok(Number.isFinite(x) && Math.abs(x) <= 1.25, `${rel} x=${x}`)
        assert.ok(Number.isFinite(y) && Math.abs(y) <= 1.25, `${rel} y=${y}`)
        assert.ok(Number.isFinite(z) && Math.abs(z) <= 0.75, `${rel} z=${z}`)
        assert.ok(Number.isFinite(b) && b >= 0.1 && b <= 1.01, `${rel} b=${b}`)
      }
    }
  })

  test('parseCloudBuffer rejects malformed sizes', () => {
    assert.throws(() => parseCloudBuffer(new ArrayBuffer(64)))
  })
})
