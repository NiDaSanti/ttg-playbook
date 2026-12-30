import type { DraftPlayer } from '../types/draft'
import { FIELD_WIDTH } from './coords'
import { quarterbackOf, setSteps, stepsOf } from './moves'
import { treesFor } from './routes'

// Play action in one tap: a back runs like they have it, and the quarterback keeps it and throws.
// Works on top of whatever routes are already drawn.

export type Fake = { name: string; about: string; run: 'Dive' | 'Off tackle' | 'Sweep'; quarterback: '5-step drop' | 'Roll' }
export const FAKES: Fake[] = [
  { name: 'Up the middle', about: 'Holds the linebackers', run: 'Dive', quarterback: '5-step drop' },
  { name: 'Off tackle', about: 'Pulls in the safety', run: 'Off tackle', quarterback: '5-step drop' },
  { name: 'Wide', about: 'Everyone runs with it', run: 'Sweep', quarterback: '5-step drop' },
  { name: 'Bootleg', about: 'Fake it and roll the other way', run: 'Off tackle', quarterback: 'Roll' },
]

export const isPlayAction = (players: DraftPlayer[]): boolean => {
  const steps = stepsOf(players)
  return steps.length > 0 && steps.every(({ how }) => how === 'fake')
}

// Who can sell it. The deepest back does it best.
export const fakersFor = (players: DraftPlayer[]): DraftPlayer[] =>
  players.filter(({ side, group }) => side === 'offense' && group === 'RB').sort((a, b) => a.start.y - b.start.y)

export const fakerOf = (players: DraftPlayer[]): DraftPlayer | undefined => (isPlayAction(players) ? stepsOf(players)[0].player : undefined)

// The way each path is named, for a player going left or right.
const pathFor = (player: DraftPlayer, name: string, fieldWidth: number) =>
  treesFor(player, fieldWidth).flatMap(({ presets }) => presets).find((preset) => preset.name === name)

const isSame = (player: DraftPlayer, name: string, fieldWidth: number) =>
  JSON.stringify(pathFor(player, name, fieldWidth)?.points) === JSON.stringify(player.points)

// Which fake is on, and which way it goes.
export function fakeOn(players: DraftPlayer[], fieldWidth = FIELD_WIDTH): { fake: Fake; way: 'left' | 'right' } | undefined {
  const [back, quarterback] = [fakerOf(players), quarterbackOf(players)]
  if (!back || !quarterback) return undefined
  for (const fake of FAKES) {
    for (const way of ['left', 'right'] as const) {
      const drop = fake.quarterback === 'Roll' ? `Roll ${way === 'left' ? 'right' : 'left'}` : fake.quarterback
      if (isSame(back, `${fake.run} ${way}`, fieldWidth) && isSame(quarterback, drop, fieldWidth)) return { fake, way }
    }
  }
  return undefined
}

export function setPlayAction(players: DraftPlayer[], id: string, { run, quarterback: drop }: Fake, way: 'left' | 'right', fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const quarterback = quarterbackOf(players)
  if (!quarterback) return players
  const names = new Map([[id, `${run} ${way}`], [quarterback.id, drop === 'Roll' ? `Roll ${way === 'left' ? 'right' : 'left'}` : drop]])
  const drawn = players.map((player): DraftPlayer => {
    const name = names.get(player.id)
    const path = name ? pathFor(player, name, fieldWidth) : undefined
    // Nobody runs with it anymore, and whoever fakes isn't looking for a pass.
    return { ...player, carries: false, ...(path && { points: path.points, pathType: path.pathType, note: undefined }), ...(player.id === id && { read: undefined, hot: false, target: undefined, wait: undefined }) }
  })
  return setSteps(drawn, [{ id, how: 'fake' }]).map((player) => (player.carries ? { ...player, carries: false } : player))
}

// A plain pass again, with every route left as it is.
export const clearFake = (players: DraftPlayer[]): DraftPlayer[] => setSteps(players, stepsOf(players).filter(({ how }) => how !== 'fake').map(({ player, how }) => ({ id: player.id, how })))
