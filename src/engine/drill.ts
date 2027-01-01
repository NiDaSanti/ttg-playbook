import type { Group, Play, Player, Side } from '../types/play'
import type { DrillKind } from '../types/rep'
import { coverageOf } from './options'
import { isOpen, isRun, matchUp, rehearse, type Ball, type Pass, type Rehearsal } from './matchup'
import { questionsFor, routesLike, runSide, type Question } from './quiz'
import { routeName } from './routeName'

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
  // The right answer, when it's one of a few, and what they are if it isn't the same few every time.
  answer?: string
  choices?: string[]
  // Who to watch.
  target?: Player
  rehearsal?: Rehearsal
  // What the viewer has to know, in the drill about knowing your job.
  question?: Question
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
  blitz: [
    { value: 'left', name: 'Left' },
    { value: 'middle', name: 'Middle' },
    { value: 'right', name: 'Right' },
    { value: 'none', name: 'No blitz' },
  ],
  // As the defense sees it.
  'run-way': [
    { value: 'left', name: 'Your left' },
    { value: 'middle', name: 'Middle' },
    { value: 'right', name: 'Your right' },
  ],
}

// The drills each side does live, besides knowing their jobs.
export const DRILLS_ON = { offense: ['open', 'man-zone', 'blitz'], defense: ['run-pass', 'run-way', 'route'] } as const satisfies Record<Side, DrillKind[]>
export const sideOfDrill = (kind: Exclude<DrillKind, 'job'>): Side => ((DRILLS_ON.defense as readonly DrillKind[]).includes(kind) ? 'defense' : 'offense')

// How far from the center still counts as up the middle, in yards.
const INSIDE = 3.5
const USUAL_RUSH = 4

// Where the extra rusher comes from, as the offense sees it. Left out when they come from more
// than one place, or when it isn't clear that anyone extra is coming.
export function blitzSide({ kind, players, rushers = [], fieldWidth = 53.3 }: Play): 'left' | 'middle' | 'right' | 'none' | undefined {
  const coming = players.filter(({ id }) => rushers.includes(id))
  const extra = coming.filter(({ group }) => group !== 'DL')
  if (extra.length === 0) return kind === 'blitz' ? undefined : 'none'
  if (kind === 'front') return undefined
  // With three linemen, a linebacker is always the fourth.
  if (kind !== 'blitz' && coming.length <= USUAL_RUSH) return 'none'
  const sides = new Set(extra.map(({ start }) => (Math.abs(start.x - fieldWidth / 2) <= INSIDE ? 'middle' : start.x < fieldWidth / 2 ? 'left' : 'right')))
  return sides.size === 1 ? [...sides][0] : undefined
}

// The defense looks back the other way.
const FACING = { Left: 'right', Middle: 'middle', Right: 'left' } as const
const wayOf = (play: Play) => {
  const side = runSide(play)
  return side && FACING[side]
}

// Whoever has a route that has a name. With an option, it depends on the defense.
const named = (play: Play) => play.players.filter((player) => (player.group === 'WR' || player.group === 'TE') && !player.option && routeName(player, play.fieldWidth))

// The answer, when the plays alone decide it.
function answerOf(kind: DrillKind, offense: Play, defense: Play): string | undefined {
  if (kind === 'run-pass') return isRun(offense) ? 'run' : 'pass'
  if (kind === 'man-zone') return coverageOf(defense)
  if (kind === 'blitz') return blitzSide(defense)
  return kind === 'run-way' ? wayOf(offense) : undefined
}

const has = (play: Play, group: Player['group'], side: Player['side']) =>
  play.players.some((player) => player.group === group && player.side === side)

export const GROUPS_ON: Record<Player['side'], Group[]> = { offense: ['QB', 'RB', 'WR', 'TE', 'OL'], defense: ['DL', 'LB', 'DB'] }

// One position, or a whole side.
export type Who = Group | Side
export const isWho = ({ side, group }: Pick<Player, 'side' | 'group'>, who?: Who) => who === undefined || who === side || who === group
export const isGroupOf = (group: Group, who?: Who) => isWho({ group, side: GROUPS_ON.defense.includes(group) ? 'defense' : 'offense' }, who)

// Everything one play can ask. Left out, `who` is every position.
function asksOf(play: Play, who?: Who): { viewer: Player; question: Question }[] {
  if (play.category === 'special-teams') return []
  return play.players
    .filter((player) => player.side === play.category && isWho(player, who))
    .flatMap((viewer) => questionsFor(viewer, play).map((question) => ({ viewer, question })))
}

export const countAsks = (plays: Play[], who?: Who) => plays.reduce((sum, play) => sum + asksOf(play, who).length, 0)

// The plays the player is tested on, and what they run against. A quarterback or a receiver
// practices their own plays, and a defender watches the offense's.
export function sidesOf(kind: DrillKind, plays: Play[], who?: Who): { ours: Play[]; theirs: Play[] } {
  if (kind === 'job') return { ours: plays.filter((play) => asksOf(play, who).length > 0), theirs: plays.filter(({ category }) => category === 'offense' || category === 'defense') }
  const { offense, defense } = playsForDrill(kind, plays)
  return { ours: offense, theirs: defense }
}

// The plays a drill about reading the other team can use.
export function playsForDrill(kind: Exclude<DrillKind, 'job'>, plays: Play[]): { offense: Play[]; defense: Play[] } {
  // Is it a run or a pass? With a trick play, or when the quarterback decides, there's no one answer.
  const offense = plays.filter((play) => play.category === 'offense' && has(play, 'QB', 'offense') && !play.moves && !play.decide)
  const defense = plays.filter((play) => play.category === 'defense')
  if (kind === 'run-pass') {
    // With no runs, the answer would always be pass.
    return { offense: offense.some(isRun) ? offense : [], defense: defense.filter((play) => has(play, 'LB', 'defense')) }
  }
  const passes = offense.filter((play) => !isRun(play))
  if (kind === 'open') return { offense: passes, defense }
  if (kind === 'route') return { offense: passes.filter((play) => named(play).length > 0), defense: defense.filter((play) => has(play, 'DB', 'defense')) }
  // With one answer every time, there's nothing to practice.
  const varied = (list: Play[], answer: (play: Play) => string | undefined) => (new Set(list.map(answer)).size > 1 ? list : [])
  if (kind === 'run-way') {
    const runs = offense.filter((play) => isRun(play) && wayOf(play))
    return { offense: varied(runs, wayOf), defense: defense.filter((play) => has(play, 'DL', 'defense') || has(play, 'LB', 'defense')) }
  }
  if (kind === 'blitz') return { offense: passes, defense: varied(defense.filter(blitzSide), blitzSide) }
  return {
    offense: passes.filter((play) => has(play, 'WR', 'offense')),
    defense: defense.filter((play) => coverageOf(play)),
  }
}

// Whether there's anything to practice on a play. Nobody asks about kicks yet.
export const canPractice = (play: Play): boolean => asksOf(play).length > 0

// The play runs against someone, so the player sees their job for real after they answer.
export function makeJobRep(ours: Play, theirs: Play, { viewer: drawn, question }: { viewer: Player; question: Question }): Rep | undefined {
  const { play, ball, pass } = matchUp(ours, theirs)
  const viewer = play.players.find(({ id }) => id === drawn.id)
  if (!viewer) return undefined
  const [offense, defense] = ours.category === 'offense' ? [ours, theirs] : [theirs, ours]
  return { kind: 'job', offense, defense, play, ball, pass, viewer, limit: Infinity, question, answer: question.answer }
}

// `eyes` is the position to see it from, when it's one that could make the call.
export function makeRep(kind: Exclude<DrillKind, 'job'>, offense: Play, defense: Play, random = Math.random, eyes?: Group): Rep | undefined {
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
  const inside = (...groups: Group[]) => groups.flatMap((wanted) => play.players.filter(({ group }) => group === wanted).sort((a, b) => fromMiddle(a) - fromMiddle(b)))[0]
  const limit = Math.max(1, ...play.players.flatMap(({ path }) => path.map(({ time }) => time)))
  if (kind === 'route') {
    const routes = named(offense)
    const drawn = routes[Math.floor(random() * routes.length)]
    const target = play.players.find(({ id }) => id === drawn?.id)
    const answer = drawn && routeName(drawn, offense.fieldWidth)
    if (!target || !answer) return undefined
    const away = ({ start }: Player) => Math.hypot(start.x - target.start.x, start.y - target.start.y)
    const viewer = play.players.filter(({ group }) => group === 'DB').sort((a, b) => away(a) - away(b))[0]
    return viewer && { kind, offense, defense, play, ball, pass, viewer, limit, answer, target, choices: routesLike(answer, `${offense.id} ${target.id}`) }
  }
  const own = eyes && GROUPS_ON[sideOfDrill(kind)].includes(eyes) ? inside(eyes) : undefined
  const viewer =
    own ? own
    : kind === 'run-pass' ? inside('LB')
    : kind === 'run-way' ? inside('DL', 'LB')
    // Whoever stays in to protect.
    : kind === 'blitz' ? inside('RB', 'QB')
    : play.players.filter(({ group }) => group === 'WR').sort((a, b) => fromMiddle(b) - fromMiddle(a))[0]
  const answer = answerOf(kind, offense, defense)
  if (!viewer || !answer) return undefined
  return { kind, offense, defense, play, ball, pass, viewer, limit, answer }
}

const TRIES = 60

// How often a play that was missed comes back: more with more of them, but never most of the set.
const againChance = (missed: number) => Math.min(0.5, missed * 0.15)

type Options = {
  // Keeps it to these plays, by id.
  only?: string[]
  // What was already asked in this set, oldest first.
  done?: Rep[]
  // What the player keeps missing: the ids of the plays they were reading.
  again?: string[]
  // For knowing your job. Left out, it asks every position.
  who?: Who
  // For the other drills: whose eyes to see it through.
  eyes?: Group
  random?: () => number
}

const askedIn = ({ offense, defense, viewer, question }: Rep) => `${viewer.side === 'offense' ? offense.id : defense.id} ${viewer.id} ${question?.text}`

function nextJob(plays: Play[], { only, done = [], again = [], who, random = Math.random }: Options): Rep | undefined {
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]
  const all = sidesOf('job', plays, who)
  const mine = only ? all.ours.filter(({ id }) => only.includes(id)) : all.ours
  const missed = mine.filter(({ id }) => again.includes(id))
  const asked = new Set(done.map(askedIn))
  const last = done.at(-1)
  let spare: Rep | undefined
  for (let i = 0; i < TRIES && mine.length > 0; i++) {
    const ours = pick(random() < againChance(missed.length) ? missed : mine)
    const theirs = pick(all.theirs.filter(({ category }) => category !== ours.category))
    if (!theirs) continue
    const asks = asksOf(ours, who)
    const isNew = ({ viewer, question }: (typeof asks)[number]) => !asked.has(`${ours.id} ${viewer.id} ${question.text}`)
    const fresh = asks.filter(isNew)
    // Everything on this play was asked, so another play is better, if there is one.
    if (fresh.length === 0 && i < TRIES - 1) {
      const other = pick(asks)
      if (!spare || (last && askedIn(spare) === askedIn(last))) spare = makeJobRep(ours, theirs, other)
      continue
    }
    const rep = makeJobRep(ours, theirs, pick(fresh.length > 0 ? fresh : asks))
    if (rep) return rep
  }
  return spare
}

// A new rep at random. With a few answers, each comes up about as often, so guessing one
// doesn't pay.
export function nextRep(
  kind: DrillKind,
  plays: Play[],
  options: Options = {},
): Rep | undefined {
  if (kind === 'job') return nextJob(plays, options)
  const { only, done = [], again = [], eyes, random = Math.random } = options
  const last = done.at(-1)
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)]
  const { offense, defense } = playsForDrill(kind, plays)
  const mine = only ? offense.filter(({ id }) => only.includes(id)) : offense
  // A defender reads the offense, and everyone else reads the defense.
  const isMissed = ({ id }: Play) => again.includes(id)
  const [missedOurs, missedTheirs] = sideOfDrill(kind) === 'defense' ? [mine.filter(isMissed), []] : [[], defense.filter(isMissed)]
  if (mine.length === 0 || defense.length === 0) return undefined
  // Only answers that can come up.
  const possible = new Set(sideOfDrill(kind) === 'defense' ? mine.map((ours) => answerOf(kind, ours, defense[0])) : defense.map((theirs) => answerOf(kind, mine[0], theirs)))
  const wanted = pick((CHOICES[kind] ?? []).filter(({ value }) => possible.has(value)))?.value
  let spare: Rep | undefined
  // Pairs with nothing to ask, like when nobody gets open. Running one again is slow and won't help.
  const useless = new Set<string>()
  for (let i = 0; i < TRIES && useless.size < mine.length * defense.length; i++) {
    const from = (all: Play[], missed: Play[]) => pick(random() < againChance(missed.length) ? missed : all)
    const [ours, theirs] = [from(mine, missedOurs), from(defense, missedTheirs)]
    if (ours.id === last?.offense.id && theirs.id === last.defense.id) continue
    const pair = `${ours.id} ${theirs.id}`
    if (useless.has(pair)) continue
    if (wanted && spare && answerOf(kind, ours, theirs) !== wanted) continue
    const rep = makeRep(kind, ours, theirs, random, eyes)
    if (!rep) {
      useless.add(pair)
      continue
    }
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
    .filter((other) => isOpen(other) && other.to.y >= 0)
    .sort((a, b) => b.score - a.score)
  const better = others[0] && others[0].score > score + CLOSE ? others[0] : undefined
  if (!isOpen(pass)) {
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
      text: `A defender ${space > 2.5 ? 'could get there on a throw that hard' : `could get ${space < 1 ? 'right on' : `within ${yards(space)} of`} ${receiver.label}`}. ${advice}`,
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

// What was really going on, in the drills with a few answers.
function truthOf({ kind, offense, defense, answer, target }: Rep): string {
  if (kind === 'run-pass') return `${offense.name} is a ${offense.kind === 'play-action' ? 'fake run, then a pass' : answer}.`
  if (kind === 'man-zone') return `${defense.name} is ${answer} coverage.`
  if (kind === 'blitz') return answer === 'none' ? `Nobody extra came in ${defense.name}.` : `${defense.name} came ${answer === 'middle' ? 'up the middle' : `from the ${answer}`}.`
  if (kind === 'run-way') return `${offense.name} went ${answer === 'middle' ? 'up the middle' : `to your ${answer}`}.`
  return `${target?.label} ran ${/^[AEIO]/.test(answer ?? '') ? 'an' : 'a'} ${answer?.toLowerCase()} in ${offense.name}.`
}

export function judgeLate(rep: Rep): Verdict {
  const { kind, rehearsal } = rep
  if (kind !== 'open') return { isRight: false, title: 'Too late', text: truthOf(rep) }
  const best = rehearsal?.best
  return {
    isRight: false,
    title: rehearsal?.isSack ? 'Sacked' : 'Too late',
    text: best ? `${best.receiver.label} was open ${where(best.to.y)}, ${best.time.toFixed(1)} seconds in.` : '',
    instead: best,
  }
}

export function judgeChoice(rep: Rep, choice: string, time: number): Verdict {
  const { answer, question } = rep
  const isRight = choice === answer
  if (question) return { isRight, title: isRight ? 'You know it' : `It’s ${question.answer}`, text: question.why }
  const seconds = `${time.toFixed(1)} seconds`
  return { isRight, title: isRight ? `Correct, in ${seconds}` : 'Not this time', text: truthOf(rep) }
}
