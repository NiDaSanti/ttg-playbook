import type { Play, Player } from '../types/play'
import type { DrillKind } from '../types/rep'
import { coverageOf } from './options'
import { OPEN, isRun, matchUp, rehearse, type Ball, type Pass, type Rehearsal } from './matchup'

// Practice reps. A play runs against a defense the player hasn't been told about, and
// they make the call their position makes.

export type Rep = {
  kind: DrillKind
  offense: Play
  defense: Play
  // Both teams on the field. Defenders' ids start with "vs-".
  play: Play
  ball?: Ball
  pass?: Pass
  // Whose eyes the rep is seen through.
  viewer: Player
  // Seconds after the snap when it's too late to answer.
  limit: number
  // The right answer, when there are only two.
  answer?: string
  rehearsal?: Rehearsal
}

export const CHOICES: Partial<Record<DrillKind, { value: string; name: string }[]>> = {
  'run-pass': [
    { value: 'run', name: 'Run' },
    { value: 'pass', name: 'Pass' },
  ],
  'man-zone': [
    { value: 'man', name: 'Man' },
    { value: 'zone', name: 'Zone' },
  ],
}

const has = (play: Play, group: Player['group'], side: Player['side']) =>
  play.players.some((player) => player.group === group && player.side === side)

// The plays a drill can use.
export function playsForDrill(kind: DrillKind, plays: Play[]): { offense: Play[]; defense: Play[] } {
  // Is it a run or a pass? With a trick play, or when the quarterback decides, there's no one answer.
  const offense = plays.filter((play) => play.category === 'offense' && has(play, 'QB', 'offense') && !play.moves && !play.decide)
  const defense = plays.filter((play) => play.category === 'defense')
  if (kind === 'run-pass') {
    // With no runs, the answer would always be pass.
    return { offense: offense.some(isRun) ? offense : [], defense: defense.filter((play) => has(play, 'LB', 'defense')) }
  }
  const passes = offense.filter((play) => !isRun(play))
  if (kind === 'open') return { offense: passes, defense }
  return {
    offense: passes.filter((play) => has(play, 'WR', 'offense')),
    defense: defense.filter((play) => coverageOf(play)),
  }
}

// Whether a play has reads of its own to practice. On a run, there's nobody to throw to.
export function canPractice(play: Play): boolean {
  return playsForDrill('open', [play]).offense.length > 0
}

export function makeRep(kind: DrillKind, offense: Play, defense: Play): Rep | undefined {
  if (kind === 'open') {
    // Those two were drawn so nobody gets open, so there's no right throw to find.
    if (defense.beats === offense.id) return undefined
    const rehearsal = rehearse(offense, defense)
    const { play, limit, best } = rehearsal
    const viewer = play.players.find(({ group, side }) => group === 'QB' && side === 'offense')
    if (!best || !viewer) return undefined
    return { kind, offense, defense, play, limit, viewer, rehearsal, ball: rehearsal.ballFor() }
  }
  const { play, ball, pass } = matchUp(offense, defense)
  const middle = (play.fieldWidth ?? 53.3) / 2
  const fromMiddle = ({ start }: Player) => Math.abs(start.x - middle)
  const viewer =
    kind === 'run-pass'
      ? play.players
          .filter(({ group, side }) => group === 'LB' && side === 'defense')
          .sort((a, b) => fromMiddle(a) - fromMiddle(b))[0]
      : play.players.filter(({ group }) => group === 'WR').sort((a, b) => fromMiddle(b) - fromMiddle(a))[0]
  const answer = kind === 'run-pass' ? (isRun(offense) ? 'run' : 'pass') : coverageOf(defense)
  if (!viewer || !answer) return undefined
  const limit = Math.max(1, ...play.players.flatMap(({ path }) => path.map(({ time }) => time)))
  return { kind, offense, defense, play, ball, pass, viewer, limit, answer }
}

const TRIES = 60

// A new rep at random. With two answers, each comes up about as often, so guessing one
// doesn't pay. `only` keeps it to one play.
export function nextRep(
  kind: DrillKind,
  plays: Play[],
  { only, last, random = Math.random }: { only?: string; last?: Rep; random?: () => number } = {},
): Rep | undefined {
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]
  const { offense, defense } = playsForDrill(kind, plays)
  const mine = only ? offense.filter(({ id }) => id === only) : offense
  const wanted = pick(CHOICES[kind] ?? [])?.value
  let spare: Rep | undefined
  for (let i = 0; i < TRIES && mine.length > 0 && defense.length > 0; i++) {
    const [ours, theirs] = [pick(mine), pick(defense)]
    if (ours.id === last?.offense.id && theirs.id === last.defense.id) continue
    if (wanted && spare && (kind === 'run-pass' ? isRun(ours) !== (wanted === 'run') : coverageOf(theirs) !== wanted)) {
      continue
    }
    const rep = makeRep(kind, ours, theirs)
    if (!rep) continue
    if (!wanted || rep.answer === wanted) return rep
    spare = rep
  }
  return spare
}

export type Verdict = {
  isRight: boolean
  title: string
  text: string
  // The throw that was made, and after a miss, the one that was there.
  pass?: Pass
  instead?: Pass
}

const yards = (n: number) => `${Math.round(n)} yard${Math.round(n) === 1 ? '' : 's'}`
const where = (y: number) => (y < 0 ? 'behind the line' : y < 1 ? 'at the line' : `${yards(y)} deep`)

// How far behind the best throw another one can be and still be just as good.
const CLOSE = 1

export function judgeThrow(rehearsal: Rehearsal, receiverId: string, time: number): Verdict | undefined {
  const pass = rehearsal.tryThrow(receiverId, time)
  if (!pass) return undefined
  const { receiver, space, to, score } = pass
  const others = rehearsal.receivers
    .filter(({ id }) => id !== receiverId)
    .flatMap(({ id }) => rehearsal.tryThrow(id, time) ?? [])
    .filter((other) => other.space >= OPEN && other.to.y >= 0)
    .sort((a, b) => b.score - a.score)
  const better = others[0] && others[0].score > score + CLOSE ? others[0] : undefined
  if (space < OPEN) {
    const { best } = rehearsal
    const instead = others[0] ?? best
    const advice =
      others[0] ? `${others[0].receiver.label} was open ${where(others[0].to.y)}.`
      : !best ? 'Nobody was open.'
      : best.time > time ? `Nobody was open yet. ${best.receiver.label} was about to be, ${where(best.to.y)}.`
      : `${best.receiver.label} was open sooner, ${where(best.to.y)}.`
    return {
      isRight: false,
      title: 'Covered',
      text: `A defender was ${space < 1 ? 'right on' : `${yards(space)} from`} ${receiver.label}. ${advice}`,
      pass,
      instead,
    }
  }
  return {
    isRight: true,
    title: better ? 'Open' : 'Great read',
    text: `${receiver.label} had ${space > 5 ? 'nobody within 5 yards' : `${yards(space)} of room`}, ${where(to.y)}.${
      better ? ` ${better.receiver.label} was even better, ${where(better.to.y)}.` : ''
    }`,
    pass,
  }
}

export function judgeLate({ kind, rehearsal, answer }: Rep): Verdict {
  if (kind !== 'open') return { isRight: false, title: 'Too late', text: `It was ${answer}.` }
  const best = rehearsal?.best
  return {
    isRight: false,
    title: rehearsal?.isSack ? 'Sacked' : 'Too late',
    text: best ? `${best.receiver.label} was open ${where(best.to.y)}, ${best.time.toFixed(1)} seconds in.` : '',
    instead: best,
  }
}

export function judgeChoice({ kind, offense, defense, answer }: Rep, choice: string, time: number): Verdict {
  const isRight = choice === answer
  const seconds = `${time.toFixed(1)} seconds`
  const text =
    kind === 'run-pass'
      ? `${offense.name} is a ${offense.kind === 'play-action' ? 'fake run, then a pass' : answer}.`
      : `${defense.name} is ${answer} coverage.`
  return { isRight, title: isRight ? `Right, in ${seconds}` : 'Not this time', text }
}
