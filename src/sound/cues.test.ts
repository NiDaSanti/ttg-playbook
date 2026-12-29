import { expect, test } from 'vitest'
import { plays } from '../data/plays'
import { matchUp } from '../engine/matchup'
import { playDuration } from '../engine/motion'
import { cuesOf } from './cues'

const show = (offense: string, defense: string) => matchUp(plays.find(({ id }) => id === offense)!, plays.find(({ id }) => id === defense)!)
const namesOf = (cues: ReturnType<typeof cuesOf>) => cues.map(({ name }) => name)

test('a pass is snapped, thrown and caught, exactly when the play says', () => {
  const { play, ball, pass } = show('slant', 'cover-3')
  const cues = cuesOf(play, ball, pass)
  expect(cues[0]).toMatchObject({ time: 0, name: 'snap' })
  expect(cues.find(({ name }) => name === 'throw')?.time).toBe(pass!.time)
  expect(cues.find(({ name }) => name === 'catch')?.time).toBe(pass!.arrives)
  expect(namesOf(cues)).toContain('pads')
  expect(namesOf(cues)).not.toContain('handoff')
  expect(namesOf(cues).at(-1)).toBe('whistle')
})

test('a dropped ball isn’t caught, and nobody cheers', () => {
  const { play, ball, pass } = show('slant', 'cover-3')
  const names = namesOf(cuesOf(play, ball, { ...pass!, isMissed: true }))
  expect(names).toContain('drop')
  expect(names).not.toContain('catch')
  expect(names).not.toContain('cheer')
})

test('a run has a handoff, footsteps and a hit', () => {
  const { play, ball, pass } = show('inside-zone', 'cover-3')
  const names = namesOf(cuesOf(play, ball, pass))
  expect(names).toEqual(expect.arrayContaining(['handoff', 'step', 'hit']))
  expect(names).not.toContain('throw')
})

test('a drill that stops early has no whistle, and nothing after it stops', () => {
  const { play, ball, pass } = show('slant', 'cover-3')
  const cues = cuesOf(play, ball, pass, 0.8)
  expect(namesOf(cues)).not.toContain('whistle')
  expect(Math.max(...cues.map(({ time }) => time))).toBeLessThanOrEqual(0.8)
})

test('every play can be heard, in order, before it ends', () => {
  for (const play of plays) {
    const times = cuesOf(play).map(({ time }) => time)
    expect(times).toEqual([...times].sort((a, b) => a - b))
    expect(times.every((time) => time >= 0 && time <= playDuration(play))).toBe(true)
  }
})
