import type { Draft } from '../types/draft'
import type { Score } from './judge'

// Something to go after while drawing a play. Each one is won with a single play, and the
// badge is kept after that.
export type Challenge = {
  id: string
  name: string
  goal: string
  side: 'offense' | 'defense'
  // How far along this play is, out of how many. Nothing when it doesn't come up in this
  // kind of football.
  progress: (scores: Score[], draft: Draft) => { have: number; need: number } | undefined
}

type Test = (score: Score) => boolean
const is = (trait: Score['traits'][number]): Test => ({ traits }) => traits.includes(trait)
const won: Test = ({ isWin }) => isWin

// Win against every look of one kind, or all but a few. With only one of them, it's hardly
// a challenge.
const beatAll = (test: Test, but = 0): Challenge['progress'] => (scores) => {
  const some = scores.filter(test)
  const need = some.length - but
  return some.length > 1 ? { have: Math.min(need, some.filter(won).length), need } : undefined
}
const share = (part: number, extra: (scores: Score[], draft: Draft) => boolean = () => true): Challenge['progress'] => (scores, draft) =>
  scores.length > 0 ? { have: extra(scores, draft) ? Math.min(scores.filter(won).length, Math.ceil(scores.length * part)) : 0, need: Math.ceil(scores.length * part) } : undefined
const atLeast = (need: number, test: Test): Challenge['progress'] => (scores) =>
  scores.length > 0 ? { have: Math.min(need, scores.filter(test).length), need } : undefined

const DEEP = 12

// With nobody blocking in 7-on-7 flag, runs don't get far enough to win.
const ground: Challenge['progress'] = (scores, draft) =>
  draft.format === 'flag-7' ? undefined : share(1 / 3, () => scores.every(({ result }) => result === 'run' || result === 'stopped'))(scores, draft)

export const CHALLENGES: Challenge[] = [
  { id: 'first-win', side: 'offense', name: 'On the board', goal: 'Beat a defense', progress: atLeast(1, won) },
  { id: 'zone', side: 'offense', name: 'Zone beater', goal: 'Beat every zone defense', progress: beatAll(is('zone')) },
  { id: 'man', side: 'offense', name: 'Man beater', goal: 'Beat every man defense', progress: beatAll(is('man')) },
  { id: 'blitz', side: 'offense', name: 'Blitz burner', goal: 'Beat every blitz', progress: beatAll(is('blitz')) },
  { id: 'deep', side: 'offense', name: 'Deep shot', goal: `Hit someone ${DEEP} yards deep, 3 times`, progress: atLeast(3, ({ result, yards }) => result === 'open' && yards >= DEEP) },
  { id: 'ground', side: 'offense', name: 'Ground game', goal: 'Beat a third of the defenses with a run', progress: ground },
  { id: 'motion', side: 'offense', name: 'On the move', goal: 'Get 4 stars with someone in motion', progress: share(0.75, (_, { players }) => players.some(({ side, motion }) => side === 'offense' && motion)) },
  { id: 'perfect', side: 'offense', name: 'Unstoppable', goal: 'Beat every defense there is', progress: share(1) },
  { id: 'first-stop', side: 'defense', name: 'First stop', goal: 'Stop a play', progress: atLeast(1, won) },
  { id: 'no-fly', side: 'defense', name: 'No-fly zone', goal: 'Stop all but one pass', progress: beatAll(is('pass'), 1) },
  { id: 'wall', side: 'defense', name: 'Brick wall', goal: 'Stop every run', progress: beatAll(is('run')) },
  { id: 'sack', side: 'defense', name: 'Sack party', goal: 'Sack the quarterback twice', progress: atLeast(2, ({ result }) => result === 'sack') },
  { id: 'lockdown', side: 'defense', name: 'Lockdown', goal: 'Get 4 stars on defense', progress: share(0.75) },
]

export type Standing = Challenge & { have: number; need: number; isMet: boolean }

// Every challenge for this play, and how close it is.
export function standingsFor(scores: Score[], draft: Draft): Standing[] {
  return CHALLENGES.filter(({ side }) => side === (draft.category === 'defense' ? 'defense' : 'offense')).flatMap((challenge) => {
    const at = challenge.progress(scores, draft)
    return at ? [{ ...challenge, ...at, isMet: at.have >= at.need }] : []
  })
}

// The closest one that hasn't been won before.
export const nextUp = (standings: Standing[], earned: Set<string>): Standing | undefined =>
  standings.filter(({ id }) => !earned.has(id)).sort((a, b) => b.have / b.need - a.have / a.need || a.need - b.need)[0]
