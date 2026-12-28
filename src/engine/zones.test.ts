import { describe, expect, test } from 'vitest'
import { plays } from '../data/plays'
import { matchUp } from './matchup'
import { zonesOf } from './zones'

const play = (id: string) => plays.find((option) => option.id === id)!
const names = (id: string) => zonesOf(play(id)).map(({ name }) => name)
const countOf = (id: string, name: string) => names(id).filter((option) => option === name).length

describe('zonesOf', () => {
  test('coverages split the deep field the way they are named', () => {
    expect(countOf('cover-2', 'Deep half')).toBe(2)
    expect(countOf('cover-3', 'Deep third')).toBe(3)
    expect(countOf('cover-4', 'Deep quarter')).toBe(4)
  })

  test('a lone safety has the deep middle, and man defenders have no zone', () => {
    expect(zonesOf(play('sam-edge'))).toMatchObject([{ playerId: 'fs', name: 'Deep middle' }])
  })

  test('Cover 2 has a flat on each side', () => {
    const flats = zonesOf(play('cover-2')).filter(({ kind }) => kind === 'flat')
    expect(flats.map(({ playerId }) => playerId).sort()).toEqual(['lc', 'rc'])
  })

  test('an offense on its own has none', () => {
    expect(zonesOf(play('slant'))).toEqual([])
  })

  test('zones follow the defense into a matchup', () => {
    const zones = zonesOf(matchUp(play('slant'), play('cover-3')).play)
    expect(zones).toHaveLength(7)
    expect(zones.every(({ playerId }) => playerId.startsWith('vs-'))).toBe(true)
  })

  test.each(plays)('$name keeps its zones on the field', (option) => {
    for (const { center, rx } of zonesOf(option)) {
      expect(center.x - rx).toBeGreaterThanOrEqual(0)
      expect(center.x + rx).toBeLessThanOrEqual(53.3)
    }
  })
})
