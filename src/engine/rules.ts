import type { Draft, DraftPlayer } from '../types/draft'
import type { League } from '../types/league'
import { runConcept, type Concept } from './concepts'
import { isRushing, movePlayer } from './draft'
import { formatOf } from './league'
import { decideOf, quarterbackOf, stepsOf } from './moves'
import { targetOf } from './reads'

// Whether a play is legal, going by the drawing. Only the rules a drawing can break are here:
// where people line up, who can go out for a pass, motion, and rushing. It warns and never
// stops a coach, because leagues change rules.

export type RuleId =
  | 'offside' | 'backs' | 'line' | 'covered' | 'lineman' | 'two-motion' | 'line-motion' | 'forward-motion'
  | 'push' | 'keep' | 'rush' | 'no-rush' | 'no-run' | 'block'

export type Problem = {
  rule: RuleId
  text: string
  // The rule itself.
  why: string
  // Who to look at.
  ids: string[]
  // One tap to make it legal, when there's an easy way.
  fix?: { label: string; players: DraftPlayer[] }
}

type Rulebook = {
  // The fewest on the line, once the whole team is lined up, and the most behind it.
  line?: number
  backs?: number
  // Only the two ends of the line, and whoever is behind it, can catch a pass.
  onlyEnds?: boolean
  // How far past the line a blocker can go on a pass, in yards.
  lineman?: number
  // One player may run toward the line before the snap.
  forwardMotion?: boolean
  noPush?: boolean
  // The quarterback can't run with it until someone else has had it.
  noKeep?: boolean
  // How far back a rusher starts, in yards.
  rush?: number
  noRush?: boolean
  noRun?: boolean
  noBlocks?: boolean
}

// NFHS rules 7-2-5, 7-5-12 and 9-4, with its changes for nine, eight and six players.
const SCHOOL: Rulebook = { onlyEnds: true, lineman: 2, noPush: true }
// NFL FLAG, and the USA Football rulebooks for fives and sevens. They don't agree on pitches or
// on how many can rush, so those aren't checked.
const FLAG: Rulebook = { rush: 7, noKeep: true, noBlocks: true }

// By the ids in FORMATS.
const RULEBOOKS: Record<string, Rulebook> = {
  school: { ...SCHOOL, backs: 4 },
  // NCAA 7-1-4, 7-3-10 and 9-3-2. Pushing is fine, and pulling isn't.
  college: { backs: 4, onlyEnds: true, lineman: 3 },
  pro: { line: 7, onlyEnds: true, lineman: 1 },
  nine: { ...SCHOOL, line: 3 },
  eight: { ...SCHOOL, line: 3 },
  // Everyone can catch.
  six: { line: 3, noPush: true, noKeep: true },
  arena: { line: 4, forwardMotion: true },
  'flag-5': FLAG,
  'flag-7': FLAG,
  passing: { noRush: true, noRun: true, noBlocks: true },
}

// A drawing counts as on the line this close to it. The spots are half a yard apart.
const ON_LINE = -1.5
const STEP_BACK = -2
// A motion that comes up less than this is still going sideways.
const SIDEWAYS = 1

const isOffense = ({ side }: DraftPlayer) => side === 'offense'
export const isOnLine = (player: DraftPlayer) => isOffense(player) && player.group !== 'QB' && player.start.y >= ON_LINE
const goesOut = ({ pathType, points }: DraftPlayer) => pathType === 'route' && points.length > 0
const names = (players: DraftPlayer[]) => {
  const labels = players.map(({ label }) => label.trim() || '?')
  return labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`
}

type Lineup = Pick<Draft, 'players' | 'teamSize' | 'fieldWidth' | 'format' | 'category'>

const kindOf = ({ teamSize, fieldWidth, format }: Lineup) => formatOf({ playersPerSide: teamSize, fieldWidth, format })

// How a rule the league does its own way is saved. The same rule can differ from one kind of football to another.
export const allowKey = (lineup: Lineup, rule: RuleId) => `${kindOf(lineup)?.id ?? 'own'}:${rule}`

const bookOf = (lineup: Lineup): Rulebook => RULEBOOKS[kindOf(lineup)?.id ?? ''] ?? {}

// A league with its own number of players has no rulebook here, and neither do kicks.
export const isChecked = (lineup: Lineup) => lineup.category !== 'special-teams' && kindOf(lineup) !== undefined

// For the list of what a league allows.
export const RULE_NAMES: Record<RuleId, string> = {
  offside: 'Lining up past the ball',
  backs: 'More players behind the line',
  line: 'Fewer players on the line',
  covered: 'Covered receivers going out',
  lineman: 'Linemen downfield',
  'two-motion': 'Two players in motion',
  'line-motion': 'Motion from the line',
  'forward-motion': 'Forward motion',
  push: 'Pushing the runner',
  keep: 'Quarterback runs',
  rush: 'Close rushers',
  'no-rush': 'Rushing',
  'no-run': 'Running plays',
  block: 'Blocking',
}

export const allowedIn = (lineup: Lineup, allows: League['allows'] = []) =>
  (Object.keys(RULE_NAMES) as RuleId[]).filter((rule) => allows.includes(allowKey(lineup, rule)))

// Whether this kind of football has plays like this one. The tush push says itself where it isn't legal.
export function canCall(lineup: Lineup, concept: Concept): boolean {
  const { run, trick } = concept
  const { noKeep, noRun } = bookOf(lineup)
  if (noRun && run) return false
  // Taking the only end off the line leaves too few on it.
  if (run === 'jet') {
    const isShort = (players: DraftPlayer[]) => find({ ...lineup, players }).some(({ rule }) => rule === 'backs' || rule === 'line')
    if (!isShort(lineup.players) && isShort(runConcept(lineup.players, concept, lineup.fieldWidth))) return false
  }
  return !noKeep || (run !== 'quarterback' && trick !== 'zone read')
}

export const canBlitz = (lineup: Lineup) => !bookOf(lineup).noRush

// A blitz where everyone who rushes starts far enough back.
export function startLegal(lineup: Lineup, players: DraftPlayer[]): DraftPlayer[] {
  const { rush } = bookOf(lineup)
  if (rush === undefined) return players
  return players.map((player) => (isRushing(player) && player.start.y < rush ? movePlayer(player, { ...player.start, y: rush }, lineup.fieldWidth) : player))
}

// Everything about this drawing that would be a flag, without the ones this league allows.
export function problemsIn(lineup: Lineup, allows: League['allows'] = []): Problem[] {
  // Kicks have rules of their own, and those aren't here yet.
  if (lineup.category === 'special-teams') return []
  return find(lineup)
    .filter(({ rule }) => !allows.includes(allowKey(lineup, rule)))
    .map(({ options = [], ...problem }) => ({ ...problem, fix: bestFix(lineup, options) }))
}

type Found = Omit<Problem, 'fix'> & { options?: NonNullable<Problem['fix']>[] }

// The change that leaves the least wrong. One that only trades a problem for another isn't offered.
function bestFix(lineup: Lineup, options: NonNullable<Problem['fix']>[]): Problem['fix'] {
  const now = find(lineup).length
  return options
    .map((fix) => ({ fix, left: find({ ...lineup, players: fix.players }).length }))
    .filter(({ left }) => left < now)
    .sort((a, b) => a.left - b.left)[0]?.fix
}

function find(lineup: Lineup): Found[] {
  const { players, teamSize, fieldWidth } = lineup
  const book = bookOf(lineup)
  const offense = players.filter(isOffense)
  const quarterback = quarterbackOf(players)
  const found: Found[] = []
  const change = (who: DraftPlayer[], update: (player: DraftPlayer) => DraftPlayer) => players.map((player) => (who.includes(player) ? update(player) : player))
  const toDepth = (y: number) => (player: DraftPlayer) => movePlayer(player, { ...player.start, y }, fieldWidth)

  const offside = players.filter(({ side, start }) => (side === 'offense' ? start.y > -0.5 : start.y < 0.5))
  if (offside.length > 0) {
    found.push({
      rule: 'offside', ids: offside.map(({ id }) => id),
      text: `${names(offside)} ${offside.length > 1 ? 'are' : 'is'} offside.`,
      why: 'Both teams line up on their own side of the ball.',
      options: [{ label: 'Move back', players: change(offside, (player) => toDepth(isOffense(player) ? -1 : 1)(player)) }],
    })
  }

  // The line, from left to right.
  const line = offense.filter(isOnLine).sort((a, b) => a.start.x - b.start.x)
  const behind = offense.filter((player) => !line.includes(player))
  // The ones who could step up, so the whole backfield isn't covered in flags.
  const canStepUp = behind.filter(({ group }) => group === 'WR' || group === 'TE')
  const movable = (canStepUp.length > 0 ? canStepUp : behind).map(({ id }) => id)
  const stepUps = canStepUp
    .map((player) => ({ label: `Move ${player.label} up`, players: change([player], toDepth(-1)) }))
  if (book.backs !== undefined && behind.length > book.backs) {
    found.push({
      rule: 'backs', ids: movable,
      text: `${behind.length} players are behind the line.`,
      why: `No more than ${book.backs} can be, counting the quarterback.`,
      options: stepUps,
    })
  }
  // Half a team isn't wrong, only unfinished.
  if (book.line !== undefined && offense.length >= teamSize && line.length < book.line) {
    found.push({
      rule: 'line', ids: movable,
      text: `Only ${line.length} ${line.length === 1 ? 'player is' : 'players are'} on the line.`,
      why: `At least ${book.line} have to be.`,
      options: stepUps,
    })
  }

  const runs = offense.some(({ carries }) => carries) && decideOf(players)?.then !== 'throw'
  const isPass = !runs && offense.some(goesOut)
  if (isPass && book.onlyEnds) {
    const covered = line.slice(1, -1).filter((player) => player.group !== 'OL' && goesOut(player))
    for (const player of covered) {
      const middle = fieldWidth / 2
      const isLeft = player.start.x < middle
      const outside = line.filter(({ group, start }) => group !== 'OL' && (isLeft ? start.x < player.start.x : start.x > player.start.x))
      found.push({
        rule: 'covered', ids: [player.id],
        text: `${player.label} can’t go out for a pass.`,
        why: `${outside.length > 0 ? `${names(outside)} ${outside.length > 1 ? 'are' : 'is'} on the line farther out. ` : ''}Only the two ends of the line can catch, and players behind it.`,
        options: [
          ...(outside.length > 0 ? [{ label: `Move ${names(outside)} back`, players: change(outside, toDepth(STEP_BACK)) }] : []),
          { label: `Move ${player.label} back`, players: change([player], toDepth(STEP_BACK)) },
        ],
      })
    }
  }
  if (isPass && book.lineman !== undefined) {
    const { lineman } = book
    const target = targetOf(players, teamSize) ?? offense.filter(({ read }) => read).sort((a, b) => a.read! - b.read!)[0] ?? offense.find(({ hot }) => hot)
    // A screen is caught behind the line, so blockers can get out in front.
    const isScreen = target?.points[0] !== undefined && target.points[0].y <= 0
    const canCatch = (player: DraftPlayer) => teamSize < 11 && (player === line[0] || player === line.at(-1))
    const loose = offense.filter((player) => player.group === 'OL' && !canCatch(player) && player.points.some(({ y }) => y > lineman))
    if (loose.length > 0 && !isScreen) {
      found.push({
        rule: 'lineman', ids: loose.map(({ id }) => id),
        text: `${names(loose)} ${loose.length > 1 ? 'go' : 'goes'} too far downfield on a pass.`,
        why: `Until the ball is thrown, a lineman can’t be more than ${lineman} ${lineman === 1 ? 'yard' : 'yards'} past the line.`,
      })
    }
  }

  const moving = offense.filter(({ motion }) => motion)
  if (moving.length > 1) {
    found.push({
      rule: 'two-motion', ids: moving.map(({ id }) => id),
      text: `${names(moving)} are ${moving.length > 2 ? 'all' : 'both'} moving at the snap.`,
      why: 'Only one player can be.',
      options: moving.map((player) => ({ label: `Keep only ${player.label}’s motion`, players: change(moving.filter((other) => other !== player), (other) => ({ ...other, motion: undefined })) })),
    })
  }
  const onLine = moving.filter(isOnLine)
  if (onLine.length > 0) {
    found.push({
      rule: 'line-motion', ids: onLine.map(({ id }) => id),
      text: `${names(onLine)} ${onLine.length > 1 ? 'are' : 'is'} on the line and moving at the snap.`,
      why: 'Whoever is in motion has to be behind the line.',
      options: [{ label: `Move ${names(onLine)} back`, players: change(onLine, toDepth(STEP_BACK)) }],
    })
  }
  const forward = moving.filter(({ start, motion }) => start.y - motion!.y > SIDEWAYS)
  if (forward.length > 0 && !book.forwardMotion) {
    found.push({
      rule: 'forward-motion', ids: forward.map(({ id }) => id),
      text: `${names(forward)} ${forward.length > 1 ? 'are' : 'is'} moving toward the line at the snap.`,
      why: 'Motion goes sideways or back.',
      options: [{ label: 'Make it sideways', players: change(forward, (player) => ({ ...player, motion: { ...player.motion!, y: player.start.y } })) }],
    })
  }

  const pushing = offense.filter(({ pushes }) => pushes)
  if (book.noPush && pushing.length > 0) {
    found.push({
      rule: 'push', ids: pushing.map(({ id }) => id),
      text: `${names(pushing)} can’t push the runner.`,
      why: 'Helping the runner forward is a foul at this level.',
      options: [{ label: 'Block instead', players: change(pushing, (player) => ({ ...player, pushes: undefined })) }],
    })
  }

  const keeps = quarterback && ((quarterback.carries && !stepsOf(players).some(({ player, how }) => how !== 'fake' && player !== quarterback)) || decideOf(players)?.then === 'keep')
  if (book.noKeep && keeps) {
    found.push({
      rule: 'keep', ids: [quarterback.id],
      text: `${quarterback.label} can’t keep it and run.`,
      why: 'Someone else has to have the ball first.',
    })
  }
  const carrier = offense.find(({ carries }) => carries)
  if (book.noRun && carrier) {
    found.push({ rule: 'no-run', ids: [carrier.id], text: `${carrier.label} can’t run with it.`, why: 'Every play is a pass in this kind of football.' })
  }
  const blockers = offense.filter(({ pathType, points, takes }) => pathType === 'block' && (points.length > 0 || takes))
  if (book.noBlocks && blockers.length > 0) {
    found.push({
      rule: 'block', ids: blockers.map(({ id }) => id),
      text: `${names(blockers)} can’t block.`,
      why: 'Flag football has no blocking or screening.',
      options: [{ label: 'Take out the blocks', players: change(blockers, (player) => ({ ...player, pathType: 'route', points: [], takes: undefined })) }],
    })
  }

  const rushing = players.filter(isRushing)
  if (book.noRush && rushing.length > 0) {
    found.push({ rule: 'no-rush', ids: rushing.map(({ id }) => id), text: `${names(rushing)} can’t rush.`, why: 'Nobody goes after the quarterback in this kind of football.' })
  }
  const { rush } = book
  const close = rush === undefined ? [] : rushing.filter(({ start }) => start.y < rush)
  if (rush !== undefined && close.length > 0) {
    found.push({
      rule: 'rush', ids: close.map(({ id }) => id),
      text: `${names(close)} ${close.length > 1 ? 'start' : 'starts'} too close to rush.`,
      why: `Anyone who rushes the quarterback starts at least ${rush} yards back.`,
      options: [{ label: `Move back to ${rush} yards`, players: change(close, toDepth(rush)) }],
    })
  }
  return found
}
