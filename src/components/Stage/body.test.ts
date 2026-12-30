import { expect, test } from 'vitest'
import { plays } from '../../data/plays'
import { matchUp } from '../../engine/matchup'
import { playDuration } from '../../engine/motion'
import { conceptsFor, runConcept } from '../../engine/concepts'
import { draftToPlay, newDraft } from '../../engine/draft'
import { formationsFor, lineUpIn } from '../../data/formations'
import { looksFor } from '../../data/starters'
import { J, JOINTS, bodiesOf } from './body'
import { TAIL, heldBy, read, tracksOf } from './tracks'

const offenses = plays.filter(({ category }) => category === 'offense')
const defenses = plays.filter(({ category }) => category === 'defense')
const show = (offense: string, defense: string) => {
  const matchup = matchUp(plays.find(({ id }) => id === offense)!, plays.find(({ id }) => id === defense)!)
  const tracks = tracksOf(matchup.play, matchup.ball, matchup.pass)
  return { matchup, tracks, bodies: bodiesOf(tracks, 53.3) }
}
const FRAME = 1 / 60

const eleven = { teamSize: 11, fieldWidth: 53.3 }
const shotgun = lineUpIn([], formationsFor('offense', eleven).find(({ name }) => name === 'Shotgun')!)
const looks = looksFor('defense', eleven)
const trick = (name: string, look: number) => {
  const play = draftToPlay({ ...newDraft('custom-1'), players: runConcept(shotgun, conceptsFor(shotgun).find((concept) => concept.name === name)!) })
  const matchup = matchUp(play, looks[look])
  const tracks = tracksOf(matchup.play, matchup.ball, matchup.pass)
  return { matchup, tracks, bodies: bodiesOf(tracks, 53.3) }
}

// The biggest jolt anywhere on anybody, from one frame to the next.
function worstJolt({ tracks, bodies }: Pick<ReturnType<typeof show>, 'tracks' | 'bodies'>) {
  let before = bodies.frameAt(0).people
  let last = before
  let worst = 0
  for (let time = FRAME; time < tracks.end + TAIL; time += FRAME) {
    const { people, ball } = bodies.frameAt(time)
    if (!Number.isFinite(ball.x + ball.y + ball.z)) worst = Infinity
    people.forEach((joints, n) => {
      if (joints.length !== JOINTS) worst = Infinity
      joints.forEach((joint, j) => {
        // How much its speed changed from one frame to the next.
        const jump = joint.clone().sub(last[n][j]).sub(last[n][j].clone().sub(before[n][j])).length()
        worst = Math.max(worst, Number.isFinite(jump) ? jump : Infinity)
      })
    })
    before = last
    last = people
  }
  return worst
}

test.each(offenses.map(({ id }, i) => ({ id, defense: defenses[i % defenses.length].id })))('nothing jumps or goes missing on $id against $defense', ({ id, defense }) => {
  expect(worstJolt(show(id, defense))).toBeLessThan(0.35)
})

test.each(['Zone Read', 'RPO Slant', 'Reverse', 'Flea Flicker', 'Halfback Pass'].flatMap((name) => [0, 6, 15].map((look) => ({ name, look }))))('$name is smooth, and the ball stays in the right hands, against look $look', ({ name, look }) => {
  const shown = trick(name, look)
  const { tracks, bodies } = shown
  expect(worstJolt(shown)).toBeLessThan(0.35)
  let last = bodies.frameAt(0.4).ball
  for (let time = 0.4; time < Math.min(tracks.end, tracks.pass?.thrown ?? Infinity) - 0.05; time += FRAME) {
    const { people, ball } = bodies.frameAt(time)
    expect(ball.distanceTo(last)).toBeLessThan(0.65)
    last = ball
    if (!tracks.tosses || tracks.tosses.some((one) => time > one.time - 0.3 && time < one.arrives + 0.4)) continue
    const joints = people[heldBy(tracks, time)!]
    expect(Math.min(ball.distanceTo(joints[J.handL]), ball.distanceTo(joints[J.handR]))).toBeLessThan(0.45)
  }
})

test('a halfback pass is thrown by the back', () => {
  const { tracks, bodies } = trick('Halfback Pass', 0)
  expect(tracks.list[tracks.passer!].player.group).toBe('RB')
  const { ball, people } = bodies.frameAt(tracks.pass!.thrown - 0.01)
  expect(ball.distanceTo(people[tracks.passer!][J.handR])).toBeLessThan(0.35)
})

test('a foot on the ground stays where it is, at a full run', () => {
  const { tracks, bodies } = show('play-action-post', 'cover-4')
  const x = tracks.list.findIndex(({ player }) => player.label === 'X')
  let planted = 0
  for (let time = 0.6; time < 1.6; time += FRAME) {
    const [a, b] = [bodies.frameAt(time).people[x], bodies.frameAt(time + FRAME).people[x]]
    const bodySpeed = Math.hypot(b[J.pelvis].x - a[J.pelvis].x, b[J.pelvis].z - a[J.pelvis].z)
    const slides = [J.ankleL, J.ankleR].map((j) => Math.hypot(b[j].x - a[j].x, b[j].z - a[j].z))
    if (Math.min(...slides) < bodySpeed * 0.15) planted++
  }
  expect(planted).toBeGreaterThan(8)
})

test('the ball goes from the quarterback’s hand to the receiver’s hands', () => {
  const { matchup, tracks, bodies } = show('slant', 'cover-4')
  const { time, arrives } = matchup.pass!
  const handR = bodies.frameAt(time - 0.01)
  expect(handR.ball.distanceTo(handR.people[tracks.passer!][J.handR])).toBeLessThan(0.35)
  const caught = bodies.frameAt(arrives + 0.02)
  expect(caught.ball.distanceTo(caught.people[tracks.pass!.receiver][J.handR])).toBeLessThan(0.3)
  const after = bodies.frameAt(arrives + 0.45)
  expect(after.ball.distanceTo(after.people[tracks.pass!.receiver][J.handR])).toBeLessThan(0.3)
})

test('on a run, the runner ends up with the ball', () => {
  const { matchup, tracks, bodies } = show('inside-zone', 'cover-3')
  expect(matchup.outcome?.type).toBe('run')
  expect(tracks.list[tracks.runner!.index].player.group).toBe('RB')
  const { ball, people } = bodies.frameAt(tracks.end)
  expect(ball.distanceTo(people[tracks.runner!.index][J.handR])).toBeLessThan(0.3)
})

test('a tackle puts them both on the ground', () => {
  const found = offenses.flatMap(({ id }) => defenses.slice(0, 4).map((defense) => show(id, defense.id))).filter(({ tracks }) => tracks.tackle)
  expect(found.length).toBeGreaterThan(0)
  for (const { tracks, bodies } of found) {
    const { people } = bodies.frameAt(tracks.end + TAIL)
    expect(people[tracks.tackle!.down][J.neck].y).toBeLessThan(0.75)
  }
})

test('they’re drawn where the play says they are', () => {
  const { matchup, tracks } = show('shotgun-mesh', 'cover-3')
  const time = playDuration(matchup.play) * 0.4
  for (const { player, x, y } of tracks.list) {
    const at = player.path.length > 0 ? player : undefined
    if (!at) continue
    const near = player.path.reduce((best, point) => (Math.abs(point.time - time) < Math.abs(best.time - time) ? point : best))
    // Cuts are rounded a little, and blocks rock back and forth.
    expect(Math.hypot(read(x, tracks.begin, near.time) - near.x, read(y, tracks.begin, near.time) - near.y)).toBeLessThan(0.75)
  }
})

test('a drill can change the throw halfway through', () => {
  const { matchup } = show('slant', 'cover-4')
  const without = tracksOf(matchup.play, matchup.ball)
  expect(without.pass).toBeUndefined()
  expect(() => bodiesOf(without, 53.3).frameAt(1)).not.toThrow()
})

test('one team alone, and nobody at all, still work', () => {
  for (const play of [offenses[0], defenses[0], { ...offenses[0], players: [] }]) {
    expect(bodiesOf(tracksOf(play), 53.3).frameAt(0.5).people).toHaveLength(play.players.length)
  }
})

test('steps come in order, on the ground, and only while the play is on', () => {
  const { tracks, bodies } = show('slant', 'cover-3')
  tracks.list.forEach((_, i) => {
    const steps = bodies.stepsOf(i)
    steps.forEach(({ time, at }, k) => {
      expect(at.y).toBeLessThan(0.1)
      expect(time).toBeGreaterThanOrEqual(steps[k - 1]?.time ?? tracks.begin)
      expect(time).toBeLessThan(tracks.end + 0.3)
    })
  })
  // Somebody on this play cuts hard enough to kick up the grass.
  expect(tracks.list.some((_, i) => bodies.stepsOf(i).some(({ isHard }) => isHard))).toBe(true)
})
