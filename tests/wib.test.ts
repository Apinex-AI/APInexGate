import assert from 'node:assert/strict'
import test from 'node:test'
import { startOfWibDayIso } from '../shared/wib.ts'

test('WIB day starts at 17:00 UTC on the previous calendar day', () => {
  assert.equal(startOfWibDayIso(new Date('2026-12-12T01:30:00.000Z')), '2026-12-11T17:00:00.000Z')
  assert.equal(startOfWibDayIso(new Date('2026-12-11T23:30:52.642Z')), '2026-12-11T17:00:00.000Z')
})

test('WIB boundary flips exactly at 17:00 UTC', () => {
  assert.equal(startOfWibDayIso(new Date('2026-12-11T16:59:59.999Z')), '2026-12-10T17:00:00.000Z')
  assert.equal(startOfWibDayIso(new Date('2026-12-11T17:00:00.000Z')), '2026-12-11T17:00:00.000Z')
})
