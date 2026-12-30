import { expect, test } from 'vitest'
import { formationsFor, lineUpIn } from '../data/formations'
import { looksFor } from '../data/starters'
import { playSchema } from '../types/play'
import { conceptsFor, runConcept } from './concepts'
import { draftToPlay, newDraft, playToDraft } from './draft'
import { playsForDrill } from './drill'
import { explain } from './explain'
import { describeOutcome, matchUp, offenseWins, runAlone } from './matchup'
import { decideOf, endWithRun, endWithThrow, giveTo, holderOf, setDecide, setSteps, stepsOf, withKeeper } from './moves'
import { positionAt } from './motion'
import { treesFor } from './routes'

const eleven = { teamSize: 11, fieldWidth: 53.3 }
const shotgun = lineUpIn([], formationsFor('offense', eleven).find(({ name }) => name === 'Shotgun')!)
const looks = looksFor('defense', eleven)
const draw = (name: string) => runConcept(shotgun, conceptsFor(shotgun).find((concept) => concept.name === name)!)
const playOf = (players: ReturnType<typeof draw>) => draftToPlay({ ...newDraft('custom-1'), players })
const NAMES = ['Zone Read', 'RPO Slant', 'Reverse', 'Flea Flicker', 'Halfback Pass']
const against = (name: string) => looks.map((look) => matchUp(playOf(draw(name)), look))
const labelOf = (play: ReturnType<typeof playOf>, id?: string) => play.players.find((player) => player.id === id)?.label
const idOf = (players: ReturnType<typeof draw>, label: string) => playOf(players).players.find((player) => player.label === label)!.id


test.each(NAMES)('%s can be saved, opened again and run with nobody on defense', (name) => {
  const play = playOf(draw(name))
  expect(playSchema.safeParse(play).success).toBe(true)
  const again = draftToPlay(playToDraft(play, play.id))
  expect({ moves: again.moves, decide: again.decide, carrier: again.ballCarrier, target: again.passTo }).toEqual({ moves: play.moves, decide: play.decide, carrier: play.ballCarrier, target: play.passTo })
  expect(runAlone(play)?.ball).toBeDefined()
})

test.each(NAMES)('%s works sometimes, and not every time', (name) => {
  const wins = against(name).filter(({ outcome }) => outcome && offenseWins(outcome)).length
  expect(wins).toBeGreaterThan(3)
  expect(wins).toBeLessThan(16)
})

test.each(['Flat', 'Wheel'])('a back’s %s route doesn’t beat every defense', (route) => {
  const wins = looks.filter((look) => {
    const players = draw('Four Verts').map((player) => {
      if (player.group !== 'RB') return { ...player, target: undefined }
      const preset = treesFor(player, 53.3).flatMap(({ presets }) => presets).find((one) => one.name.startsWith(route))!
      return { ...player, points: preset.points, pathType: 'route' as const, option: undefined }
    })
    const back = players.find(({ group }) => group === 'RB')!
    const { outcome } = matchUp(playOf(endWithThrow(players, back.id)), look)
    return outcome && offenseWins(outcome)
  }).length
  expect(wins).toBeLessThan(15)
})

test('on a reverse, the receiver ends up running with it', () => {
  for (const { outcome, ball } of against('Reverse')) {
    expect(outcome?.type).toBe('run')
    if (outcome?.type === 'run' && ball?.moves?.length === 2) expect(outcome.carrier.group).toBe('WR')
  }
})

test('on a flea flicker, the quarterback gets it back before he throws', () => {
  for (const { ball, pass } of against('Flea Flicker')) if (pass) expect(pass.time).toBeGreaterThan(ball!.moves![1].arrives)
})

test('on a halfback pass, the ball leaves from the back', () => {
  for (const { play, ball, pass } of against('Halfback Pass')) {
    if (!pass) continue
    const back = play.players.find(({ group }) => group === 'RB')!
    const [from, at] = [positionAt(ball!, pass.time), positionAt(back, pass.time)]
    expect(Math.hypot(from.x - at.x, from.y - at.y)).toBeLessThan(1.5)
  }
})

test('the quarterback doesn’t make the same choice against everyone', () => {
  for (const [name, other] of [['Zone Read', 'so Q keeps it'], ['RPO Slant', 'so Q throws it']]) {
    const words = against(name).map(({ outcome }) => describeOutcome(outcome!, name, 'them'))
    expect(words.some((text) => text.includes('so R gets it'))).toBe(true)
    expect(words.some((text) => text.includes(other))).toBe(true)
    expect(words.every((text) => text.includes('so R gets it') || text.includes(other))).toBe(true)
  }
})

test('a fake never gives it up', () => {
  const start = draw('Four Verts')
  const back = idOf(start, 'R')
  const players = setSteps(start, [{ id: back, how: 'fake' }])
  expect(holderOf(players)?.group).toBe('QB')
  const play = playOf(players)
  expect(play.ballCarrier).toBeUndefined()
  expect(play.moves).toEqual([{ to: back, how: 'fake' }])
})

test('whoever ends up with it runs or throws', () => {
  const start = draw('Four Verts')
  const [back, x] = [idOf(start, 'R'), idOf(start, 'X')]
  const run = setSteps(start, [{ id: back, how: 'pitch' }])
  expect(playOf(run).ballCarrier).toBe(back)
  const thrown = playOf(endWithThrow(run, x))
  expect(thrown.ballCarrier).toBeUndefined()
  expect(labelOf(thrown, thrown.passTo)).toBe('X')
  expect(thrown.moves).toEqual([{ to: back, how: 'pitch' }])
  expect(playOf(endWithRun(endWithThrow(run, x))).ballCarrier).toBe(back)
})

test('taking a player off the field takes them out of the steps', () => {
  const players = draw('Reverse')
  const back = idOf(players, 'R')
  const left = players.filter(({ id }) => id !== back)
  expect(stepsOf(left)).toHaveLength(1)
  expect(playSchema.safeParse(playOf(left)).success).toBe(true)
})

test('the quarterback only gets a choice while there’s one handoff', () => {
  const start = draw('Dive')
  const [back, x] = [idOf(start, 'R'), idOf(start, 'X')]
  const choosing = setDecide(start, { key: 'end', then: 'keep' })
  expect(decideOf(choosing)).toEqual({ key: 'end', then: 'keep' })
  expect(playOf(setSteps(choosing, [{ id: back, how: 'hand' }, { id: x, how: 'hand' }])).decide).toBeUndefined()
  expect(playOf(giveTo(choosing, x)).decide).toBeUndefined()
})

test('the write-up says who handles it, and what the quarterback watches', () => {
  const words = (name: string) => explain(playOf(draw(name))).map(({ text }) => text).join(' ')
  expect(words('Reverse')).toContain('Q hands it to R, and R hands it to Z.')
  expect(words('Halfback Pass')).toContain('Then R throws it to X')
  expect(words('Zone Read')).toContain('Watch the end nobody blocks. If that defender goes after R, keep it and run.')
  expect(words('RPO Slant')).toContain('throw it to X')
})

test('drills leave these plays out, since there’s no one right answer', () => {
  const plays = NAMES.map((name) => playOf(draw(name)))
  expect(playsForDrill('run-pass', [...plays, playOf(draw('Dive'))]).offense).toHaveLength(1)
  expect(playsForDrill('open', plays).offense).toHaveLength(0)
})

test('a handoff becomes a run, even if the pass was for someone', () => {
  const start = draw('Four Verts')
  const play = playOf(setSteps(endWithThrow(start, idOf(start, 'X')), [{ id: idOf(start, 'R'), how: 'hand' }]))
  expect(labelOf(play, play.ballCarrier)).toBe('R')
  expect(play.passTo).toBeUndefined()
})

test('to keep it, the quarterback needs somewhere to run', () => {
  const players = draw('Dive').map((player) => (player.group === 'QB' ? { ...player, points: [] } : player))
  expect(withKeeper(players, 53.3).find(({ group }) => group === 'QB')!.points.length).toBeGreaterThan(0)
})

test.each(['Reverse', 'Flea Flicker'])('on %s, they get close enough for a real handoff', (name) => {
  const moves = runAlone(playOf(draw(name)))!.ball!.moves!
  expect(moves.map(({ how }) => how)).toEqual(name === 'Reverse' ? ['hand', 'hand'] : ['hand', 'pitch'])
})
