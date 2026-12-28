import type { DraftPlayer } from '../types/draft'
import type { Situation } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { setMotion } from './draft'
import { treesFor } from './routes'

// Whole plays in one tap: a route or a block for everyone, whatever formation they're in.
// Routes are named from the outside in, on each side of the ball.
export type Concept = {
  name: string
  about: string
  // What happens, for the play's page.
  how: string
  goodOn: Situation[]
  // The widest man, the next one in, and anyone after that.
  routes?: [outer: string, inner: string, third: string]
  // A receiver with a side to himself.
  alone?: string
  // Who runs with the ball, and where.
  run?: 'back' | 'jet' | 'quarterback'
  path?: string
}

export const CONCEPTS: Concept[] = [
  { name: 'Four Verts', about: 'Everybody deep', how: 'Every receiver runs deep to stretch the safeties. Throw to the one they leave alone.', goodOn: ['long'], routes: ['Go', 'Go', 'Go'], alone: 'Go' },
  { name: 'Slants', about: 'Quick, inside', how: 'Quick throw. The outside receivers break in while the next ones clear out to the flat.', goodOn: ['first', 'short', 'red-zone'], routes: ['Slant', 'Flat', 'Hitch'], alone: 'Slant' },
  { name: 'Mesh', about: 'Cross in traffic', how: 'Receivers cross close together over the middle to shake off man coverage.', goodOn: ['short', 'medium'], routes: ['Corner', 'Drag', 'In'], alone: 'Drag' },
  { name: 'Smash', about: 'Short and corner', how: 'One receiver stops short while another breaks to the corner. Throw where the cornerback isn’t.', goodOn: ['medium', 'red-zone'], routes: ['Hitch', 'Corner', 'Go'], alone: 'Post' },
  { name: 'Curl-Flat', about: 'High and low', how: 'One receiver curls and another goes to the flat. Throw to the one the defender leaves.', goodOn: ['first', 'medium'], routes: ['Curl', 'Flat', 'Go'], alone: 'Curl' },
  { name: 'Flood', about: 'Three on one side', how: 'Receivers go deep, middle and short on the same side, so one defender has too many to cover.', goodOn: ['first', 'medium'], routes: ['Go', 'Out', 'Flat'], alone: 'Drag' },
  { name: 'Levels', about: 'Two going in', how: 'Receivers cross at different depths. Look short first, then behind it.', goodOn: ['medium', 'long'], routes: ['In', 'Drag', 'Go'], alone: 'In' },
  { name: 'Hitches', about: 'Turn and catch', how: 'Everyone runs a few yards, stops and turns around. Throw it on time.', goodOn: ['first', 'short'], routes: ['Hitch', 'Hitch', 'Hitch'], alone: 'Hitch' },
  { name: 'Dive', about: 'Straight ahead', how: 'Quick run up the middle.', goodOn: ['short', 'red-zone'], run: 'back', path: 'Dive right' },
  { name: 'Sweep', about: 'Get to the edge', how: 'Outside run. The back races for the edge, then turns upfield.', goodOn: ['first'], run: 'back', path: 'Sweep right' },
  { name: 'Jet Sweep', about: 'Motion and go', how: 'A receiver goes in motion, takes the ball on the move and heads for the edge.', goodOn: ['first', 'medium'], run: 'jet' },
  { name: 'QB Keeper', about: 'He takes it himself', how: 'The quarterback keeps it and runs off the edge of the line.', goodOn: ['short', 'red-zone'], run: 'quarterback', path: 'Off tackle right' },
]

const isBack = ({ side, group }: DraftPlayer) => side === 'offense' && group === 'RB'
const isReceiver = ({ side, group }: DraftPlayer) => side === 'offense' && (group === 'WR' || group === 'TE')

// The concepts these players can run.
export function conceptsFor(players: DraftPlayer[]): Concept[] {
  const receivers = players.filter(isReceiver).length
  return CONCEPTS.filter(({ routes, run }) =>
    routes ? receivers >= 2
    : run === 'back' ? players.some(isBack)
    : run === 'jet' ? players.some(({ side, group }) => side === 'offense' && group === 'WR')
    : players.some(({ side, group }) => side === 'offense' && group === 'QB'),
  )
}

// Gives everyone on offense his part. Flag teams don't block, so nobody is told to.
export function runConcept(players: DraftPlayer[], concept: Concept, fieldWidth = FIELD_WIDTH, isFlag = false): DraftPlayer[] {
  const middle = fieldWidth / 2
  const { routes, alone, run, path } = concept
  const give = (player: DraftPlayer, name: string): DraftPlayer => {
    const preset = treesFor(player, fieldWidth).flatMap(({ presets }) => presets).find((option) => option.name === name)
    return preset ? { ...player, points: preset.points, pathType: preset.pathType } : player
  }
  // Back to where they line up, with nothing to do.
  const fresh = players.map((player): DraftPlayer => {
    if (player.side !== 'offense') return player
    const still = player.motion ? setMotion(player, null, players, fieldWidth) : player
    return { ...still, points: [], pathType: 'route', option: undefined, carries: false, hot: false, note: undefined }
  })
  const receivers = fresh.filter(isReceiver).sort((a, b) => Math.abs(b.start.x - middle) - Math.abs(a.start.x - middle))
  const isLeft = ({ start }: DraftPlayer) => start.x < middle
  const jet = run === 'jet' ? (receivers.filter(({ group }) => group === 'WR').at(-1) ?? undefined) : undefined
  const back = fresh.filter(isBack).sort((a, b) => a.start.y - b.start.y)[0]

  return fresh.map((player) => {
    const { side, group } = player
    if (side !== 'offense') return player
    if (group === 'OL') return isFlag ? player : give(player, run ? 'Drive' : 'Pass block')
    if (routes) {
      if (group === 'QB') return give(player, '3-step drop')
      if (group === 'RB') return give(player, isLeft(player) ? 'Flat left' : 'Flat right')
      const mates = receivers.filter((other) => isLeft(other) === isLeft(player))
      const place = mates.findIndex(({ id }) => id === player.id)
      return give(player, mates.length === 1 && alone ? alone : routes[Math.min(place, 2)])
    }
    if (player.id === jet?.id) {
      const moved = setMotion(player, 'jet', fresh, fieldWidth)
      return { ...give({ ...moved, group: 'RB' }, isLeft(player) ? 'Sweep right' : 'Sweep left'), group, carries: true }
    }
    if ((run === 'back' && player.id === back?.id) || (run === 'quarterback' && group === 'QB')) {
      return { ...give(player, path ?? 'Dive right'), carries: true }
    }
    if (group === 'QB') return player
    // Without the ball: clear out in flag, and block everywhere else.
    return isFlag ? give(player, isReceiver(player) ? 'Go' : 'Flat left') : give(player, 'Drive')
  })
}
