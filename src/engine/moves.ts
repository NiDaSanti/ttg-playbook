import type { DraftPlayer } from '../types/draft'
import { MOST_MOVES, type Decide, type How } from '../types/play'
import { pickTarget } from './reads'
import { treesFor } from './routes'

// Where the ball goes behind the line, in a drawing: the quarterback to a back, the back to a
// receiver, and so on. Each time is kept on whoever gets it, so taking a player off the field
// takes them out of it too.
export type Step = { player: DraftPlayer; how: How }

const isOffense = ({ side }: DraftPlayer) => side === 'offense'
export const quarterbackOf = (players: DraftPlayer[]) => players.find((player) => isOffense(player) && player.group === 'QB')
// A lineman can't run with it.
export const canHandle = (player: DraftPlayer) => isOffense(player) && player.group !== 'OL'

// Every time it changes hands, in order.
export function stepsOf(players: DraftPlayer[]): Step[] {
  let holder = quarterbackOf(players)
  if (!holder) return []
  const listed = players
    .filter(canHandle)
    .flatMap((player) => (player.gets ?? []).map(({ order, how }) => ({ player, how, order })))
    .sort((a, b) => a.order - b.order)
    // Nobody can hand it to himself, which happens when someone in between is taken out.
    .filter(({ player, how }) => {
      if (player === holder) return false
      if (how !== 'fake') holder = player
      return true
    })
    .map(({ player, how }) => ({ player, how }))
  if (listed.length > 0) return listed.slice(0, MOST_MOVES)
  // Someone just carries it, so the quarterback hands it off.
  const carrier = players.find((player) => isOffense(player) && player.carries)
  return carrier && carrier !== holder ? [{ player: carrier, how: 'hand' }] : []
}

// In on more than a plain handoff: he gets it, fakes it, or decides who does.
export const isInvolved = (players: DraftPlayer[], id: string): boolean =>
  players.some((player) => player.id === id && (player.gets?.length || (player.decide && decideOf(players)))) || (decideOf(players) !== undefined && holderOf(players)?.id === id)

// Who ends up with it.
export const holderOf = (players: DraftPlayer[]): DraftPlayer | undefined =>
  stepsOf(players).findLast(({ how }) => how !== 'fake')?.player ?? quarterbackOf(players)

export function decideOf(players: DraftPlayer[]): Decide | undefined {
  const steps = stepsOf(players)
  // There's only a choice while the quarterback can still pull it back.
  return steps.length === 1 && steps[0].how === 'hand' && steps[0].player.carries ? quarterbackOf(players)?.decide : undefined
}

export function setSteps(players: DraftPlayer[], steps: { id: string; how: How }[]): DraftPlayer[] {
  const kept = steps.slice(0, MOST_MOVES)
  const next = players.map((player): DraftPlayer => {
    const gets = kept.flatMap(({ id, how }, i) => (id === player.id ? [{ order: i + 1, how }] : []))
    return { ...player, gets: gets.length > 0 ? gets : undefined, decide: kept.length === 1 && kept[0].how === 'hand' ? player.decide : undefined }
  })
  const holder = holderOf(next)
  const isQuarterback = holder?.group === 'QB'
  const wasRunning = isQuarterback && players.some(({ id, carries }) => id === holder.id && carries)
  // Whoever ends up with it runs, unless he was already throwing it.
  const throws = holderOf(players)?.id === holder?.id && next.some((player) => player.target && player.id !== holder?.id)
  return next.map((player) => ({
    ...player,
    target: player.id === holder?.id || (!isQuarterback && !throws) ? undefined : player.target,
    carries: player.id === holder?.id && (isQuarterback ? wasRunning : !throws),
  }))
}

// The three ways it can end: he runs it, throws it to one player, or the quarterback looks for
// whoever's open.
export const endWithRun = (players: DraftPlayer[]): DraftPlayer[] => {
  const id = holderOf(players)?.id
  return pickTarget(players).map((player) => ({ ...player, carries: player.id === id, decide: undefined }))
}
export const endWithThrow = (players: DraftPlayer[], id?: string): DraftPlayer[] =>
  // Said out loud, since nobody is marked as carrying it anymore.
  pickTarget(keepSteps(players), id).map((player) => ({ ...player, carries: false, decide: undefined }))

const keepSteps = (players: DraftPlayer[]) => {
  const steps = stepsOf(players)
  return players.map((player): DraftPlayer => {
    const gets = steps.flatMap((step, i) => (step.player.id === player.id ? [{ order: i + 1, how: step.how }] : []))
    return { ...player, gets: gets.length > 0 ? gets : undefined }
  })
}

// Somewhere for the quarterback to run if he keeps it: away from the back. Leaves his path alone
// if he has one.
export function withKeeper(players: DraftPlayer[], fieldWidth: number): DraftPlayer[] {
  const quarterback = quarterbackOf(players)
  const back = holderOf(players)
  if (!quarterback || !back || quarterback.points.length > 0) return players
  const goesRight = (back.points.at(-1)?.x ?? back.start.x) >= back.start.x
  const keeper = treesFor(quarterback, fieldWidth).flatMap(({ presets }) => presets).find(({ name }) => name === (goesRight ? 'Off tackle left' : 'Off tackle right'))
  return players.map((player) => (player === quarterback && keeper ? { ...player, points: keeper.points, pathType: keeper.pathType } : player))
}

// Lets the quarterback decide after the snap, or not. A throw needs someone to throw to.
export function setDecide(players: DraftPlayer[], decide: Decide | undefined, throwTo?: string): DraftPlayer[] {
  const id = quarterbackOf(players)?.id
  return pickTarget(players, decide?.then === 'throw' ? throwTo : undefined).map((player) => ({ ...player, decide: player.id === id ? decide : undefined }))
}

// He carries it, straight from the quarterback. Nobody, and it's a pass again.
export const giveTo = (players: DraftPlayer[], id?: string): DraftPlayer[] =>
  players.map((player) => ({ ...player, carries: player.id === id, gets: undefined, decide: undefined }))

