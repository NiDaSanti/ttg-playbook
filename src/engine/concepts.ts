import type { DraftPlayer } from '../types/draft'
import type { Situation } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { setMotion } from './draft'
import { endWithThrow, quarterbackOf, setDecide, setSteps } from './moves'
import { routeName } from './routeName'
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
  // The routes the quarterback looks at, in order.
  reads?: string[]
  // A receiver with a side to himself.
  alone?: string
  // What the running back does on a pass, if it isn't the flat: go deep, or fake a run.
  back?: 'wheel' | 'fake' | 'boot'
  // Who runs with the ball, and where.
  run?: 'back' | 'jet' | 'quarterback'
  path?: string
  // More than a handoff, and what kind.
  trick?: 'zone read' | 'rpo' | 'reverse' | 'flicker' | 'back pass' | 'push'
}

export const CONCEPTS: Concept[] = [
  { name: 'Four Verts', about: 'Everybody deep', how: 'Every receiver runs deep to stretch the safeties. Throw to the one they leave alone.', goodOn: ['long'], reads: ['Go', 'Go', 'Flat'], routes: ['Go', 'Go', 'Go'], alone: 'Go' },
  { name: 'Slants', about: 'Quick, inside', how: 'Quick throw. The outside receivers break in while the next ones clear out to the flat.', goodOn: ['first', 'short', 'red-zone'], reads: ['Slant', 'Flat', 'Slant'], routes: ['Slant', 'Flat', 'Hitch'], alone: 'Slant' },
  { name: 'Mesh', about: 'Cross in traffic', how: 'Receivers cross close together over the middle to shake off man coverage.', goodOn: ['short', 'medium'], reads: ['Drag', 'Drag', 'Corner'], routes: ['Corner', 'Drag', 'In'], alone: 'Drag' },
  { name: 'Smash', about: 'Short and corner', how: 'One receiver stops short while another breaks to the corner. Throw where the cornerback isn’t.', goodOn: ['medium', 'red-zone'], reads: ['Hitch', 'Corner', 'Post'], routes: ['Hitch', 'Corner', 'Go'], alone: 'Post' },
  { name: 'Curl-Flat', about: 'High and low', how: 'One receiver curls and another goes to the flat. Throw to the one the defender leaves.', goodOn: ['first', 'medium'], reads: ['Curl', 'Flat', 'Curl'], routes: ['Curl', 'Flat', 'Go'], alone: 'Curl' },
  { name: 'Flood', about: 'Three on one side', how: 'Receivers go deep, middle and short on the same side, so one defender has too many to cover.', goodOn: ['first', 'medium'], reads: ['Flat', 'Out', 'Go'], routes: ['Go', 'Out', 'Flat'], alone: 'Drag' },
  { name: 'Levels', about: 'Two going in', how: 'Receivers cross at different depths. Look short first, then behind it.', goodOn: ['medium', 'long'], reads: ['Drag', 'In', 'Go'], routes: ['In', 'Drag', 'Go'], alone: 'In' },
  { name: 'Hitches', about: 'Turn and catch', how: 'Everyone runs a few yards, stops and turns around. Throw it on time.', goodOn: ['first', 'short'], reads: ['Hitch', 'Hitch', 'Hitch'], routes: ['Hitch', 'Hitch', 'Hitch'], alone: 'Hitch' },
  { name: 'Stick', about: 'Quick and safe', how: 'One receiver clears out while the next breaks out quickly. An easy throw that comes out fast.', goodOn: ['short', 'medium'], reads: ['Quick out', 'Hitch', 'Slant'], routes: ['Go', 'Quick out', 'Hitch'], alone: 'Slant' },
  { name: 'Quick Outs', about: 'Fast to the sideline', how: 'Everyone breaks to the sideline at 5 yards. Throw it before they turn.', goodOn: ['first', 'short'], reads: ['Quick out', 'Quick out', 'Quick out'], routes: ['Quick out', 'Quick out', 'Quick out'], alone: 'Quick out' },
  { name: 'Snag', about: 'A triangle', how: 'One receiver breaks in, one goes to the corner and one to the flat. Someone is always open against zone.', goodOn: ['medium', 'red-zone'], reads: ['Corner', 'Flat', 'Slant'], routes: ['Slant', 'Corner', 'Flat'], alone: 'In' },
  { name: 'Drive', about: 'Short under deep', how: 'The outside receiver drags underneath while the next one breaks in behind.', goodOn: ['short', 'medium'], reads: ['Drag', 'In', 'Post'], routes: ['Drag', 'In', 'Go'], alone: 'Post' },
  { name: 'Dagger', about: 'Clear it, then in', how: 'The inside receiver runs deep to clear space, and the outside receiver breaks into it.', goodOn: ['medium', 'long'], reads: ['Go', 'In', 'Drag'], routes: ['In', 'Go', 'Drag'], alone: 'In' },
  { name: 'Mills', about: 'Post behind an in', how: 'If the safety steps up to the receiver breaking in, throw the post over the top.', goodOn: ['first', 'long'], reads: ['Post', 'In', 'Drag'], routes: ['Post', 'In', 'Drag'], alone: 'Post' },
  { name: 'Scissors', about: 'Routes that cross deep', how: 'The outside receiver runs a post and the next runs a corner, so they cross deep.', goodOn: ['long', 'red-zone'], reads: ['Post', 'Corner', 'Flat'], routes: ['Post', 'Corner', 'Flat'], alone: 'Go' },
  { name: 'Comebacks', about: 'Deep, then back', how: 'The outside receivers push deep, then come back to the sideline for the ball.', goodOn: ['medium', 'long'], reads: ['Comeback', 'In', 'Comeback'], routes: ['Comeback', 'In', 'Go'], alone: 'Comeback' },
  { name: 'Wheel', about: 'The back goes deep', how: 'The receivers cut inside, and the running back turns up the sideline they left empty.', goodOn: ['first', 'long'], reads: ['Wheel', 'Post', 'Drag'], routes: ['Post', 'Drag', 'In'], alone: 'Post', back: 'wheel' },
  { name: 'Play-Action Shot', about: 'Fake, then deep', how: 'Fake the run up the middle to pull the defense in, then throw deep.', goodOn: ['first', 'short'], reads: ['Post', 'Go', 'Drag'], routes: ['Post', 'Go', 'Drag'], alone: 'Post', back: 'fake' },
  { name: 'Bootleg', about: 'Fake and roll', how: 'Fake the run one way while the quarterback rolls out the other, with receivers at three depths.', goodOn: ['first', 'red-zone'], reads: ['Flat', 'Drag', 'Corner'], routes: ['Corner', 'Drag', 'Flat'], alone: 'In', back: 'boot' },
  { name: 'Dive', about: 'Straight ahead', how: 'Quick run up the middle.', goodOn: ['short', 'red-zone'], run: 'back', path: 'Dive right' },
  { name: 'Sweep', about: 'Get to the edge', how: 'Outside run. The back races for the edge, then turns upfield.', goodOn: ['first'], run: 'back', path: 'Sweep right' },
  { name: 'Off Tackle', about: 'Just off the edge', how: 'The back runs just outside the end of the line.', goodOn: ['first', 'short'], run: 'back', path: 'Off tackle right' },
  { name: 'Counter', about: 'One step the wrong way', how: 'The back steps one way to fool the defense, then cuts back the other.', goodOn: ['first', 'medium'], run: 'back', path: 'Counter right' },
  { name: 'Jet Sweep', about: 'Motion and go', how: 'A receiver goes in motion, takes the ball on the move and heads for the edge.', goodOn: ['first', 'medium'], run: 'jet' },
  { name: 'QB Keeper', about: 'He takes it himself', how: 'The quarterback keeps it and runs off the edge of the line.', goodOn: ['short', 'red-zone'], run: 'quarterback', path: 'Off tackle right' },
  { name: 'Tush Push', about: 'Sneak it with a push', how: 'The quarterback follows the center low and straight ahead, and the backs push from behind. For when you need a yard. Some leagues, like most high schools, don’t allow the push, so check first.', goodOn: ['short', 'red-zone'], run: 'quarterback', path: 'Sneak', trick: 'push' },
  { name: 'Zone Read', about: 'Give it or keep it', how: 'The quarterback watches the end nobody blocks. If the end goes after the back, the quarterback keeps it and runs the other way.', goodOn: ['first', 'short'], run: 'back', path: 'Dive right', trick: 'zone read' },
  { name: 'RPO Slant', about: 'Give it or throw it', how: 'The quarterback watches a linebacker. If the linebacker steps up to stop the run, throw the slant behind them.', goodOn: ['first', 'short', 'medium'], run: 'back', path: 'Dive right', trick: 'rpo' },
  { name: 'Reverse', about: 'One way, then the other', how: 'The back runs one way and hands it to a receiver coming back the other way.', goodOn: ['first', 'medium'], run: 'back', path: 'Dive right', trick: 'reverse' },
  { name: 'Flea Flicker', about: 'Fake run, deep throw', how: 'The back takes the handoff, turns and pitches it back. The quarterback throws deep behind a defense that stepped up.', goodOn: ['first'], reads: ['Post', 'Go', 'Drag'], routes: ['Go', 'Post', 'Drag'], alone: 'Post', back: 'fake', trick: 'flicker' },
  { name: 'Halfback Pass', about: 'The back throws it', how: 'It looks like a run to the outside, but the back pulls up and throws it.', goodOn: ['first'], routes: ['Go', 'Drag', 'Go'], alone: 'Go', back: 'fake', trick: 'back pass' },
]

const isBack = ({ side, group }: DraftPlayer) => side === 'offense' && group === 'RB'
const isReceiver = ({ side, group }: DraftPlayer) => side === 'offense' && (group === 'WR' || group === 'TE')

// The concepts these players can run.
export function conceptsFor(players: DraftPlayer[]): Concept[] {
  const receivers = players.filter(isReceiver).length
  const has = (wanted: string) => players.filter(({ side, group }) => side === 'offense' && group === wanted).length
  return CONCEPTS.filter(({ routes, back, run, trick }) =>
    // It takes a line to make a defender choose.
    trick === 'push' ? has('QB') > 0 && has('RB') > 0 && has('OL') >= 3
    : trick ? has('QB') > 0 && has('RB') > 0 && receivers >= (routes ? 2 : 1) && has('WR') > 0 && (has('OL') >= 3 || (trick !== 'zone read' && trick !== 'rpo'))
    : routes ? receivers >= 2 && (!back || players.some(isBack))
    : run === 'back' ? players.some(isBack)
    : run === 'jet' ? players.some(({ side, group }) => side === 'offense' && group === 'WR')
    : players.some(({ side, group }) => side === 'offense' && group === 'QB'),
  )
}

// Gives everyone on offense his part. Flag teams don't block, so nobody is told to.
export function runConcept(players: DraftPlayer[], concept: Concept, fieldWidth = FIELD_WIDTH, isFlag = false): DraftPlayer[] {
  const middle = fieldWidth / 2
  const { routes, alone, back: fake, run, path } = concept
  const give = (player: DraftPlayer, name: string): DraftPlayer => {
    const preset = treesFor(player, fieldWidth).flatMap(({ presets }) => presets).find((option) => option.name === name)
    return preset ? { ...player, points: preset.points, pathType: preset.pathType } : player
  }
  // Back to where they line up, with nothing to do.
  const fresh = players.map((player): DraftPlayer => {
    if (player.side !== 'offense') return player
    const still = player.motion ? setMotion(player, null, players, fieldWidth) : player
    return { ...still, points: [], pathType: 'route', pushes: undefined, option: undefined, carries: false, gets: undefined, decide: undefined, hot: false, target: undefined, read: undefined, wait: undefined, note: undefined }
  })
  const receivers = fresh.filter(isReceiver).sort((a, b) => Math.abs(b.start.x - middle) - Math.abs(a.start.x - middle))
  const isLeft = ({ start }: DraftPlayer) => start.x < middle
  const jet = run === 'jet' ? (receivers.filter(({ group }) => group === 'WR').at(-1) ?? undefined) : undefined
  const back = fresh.filter(isBack).sort((a, b) => a.start.y - b.start.y)[0]

  const running = fresh.map((player) => {
    const { side, group } = player
    if (side !== 'offense') return player
    if (group === 'OL') return isFlag ? player : give(player, run ? 'Drive' : 'Pass block')
    if (routes) {
      if (group === 'QB') return give(player, fake === 'boot' ? 'Roll right' : fake ? '5-step drop' : '3-step drop')
      if (player.id === back?.id && fake) {
        const side = isLeft(player) ? 'left' : 'right'
        return give(player, fake === 'wheel' ? `Wheel ${side}` : fake === 'boot' ? 'Dive left' : 'Dive right')
      }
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
  const read = withReads(running, concept, fieldWidth)
  return concept.trick ? withTrick(read, concept.trick, fieldWidth) : read
}

// The part of a trick play that isn't a route or a block: who handles the ball, and the paths
// that make them meet.
function withTrick(players: DraftPlayer[], trick: NonNullable<Concept['trick']>, fieldWidth: number): DraftPlayer[] {
  const middle = fieldWidth / 2
  const quarterback = quarterbackOf(players)
  if (trick === 'push' && quarterback) {
    const { x } = quarterback.start
    // The two closest backs come up behind the quarterback, one at each hip.
    const pushers = players.filter(isBack).sort((a, b) => Math.hypot(a.start.x - x, a.start.y - quarterback.start.y) - Math.hypot(b.start.x - x, b.start.y - quarterback.start.y)).slice(0, 2)
      .sort((a, b) => a.start.x - b.start.x).map(({ id }) => id)
    return players.map((player): DraftPlayer => {
      if (player.id === quarterback.id) return { ...player, speed: 'slow' }
      const at = pushers.indexOf(player.id)
      if (at < 0) return player
      const side = pushers.length > 1 ? (at === 0 ? -0.8 : 0.8) : 0
      return { ...player, pushes: true, pathType: 'route', points: [{ x: x + side, y: quarterback.start.y - 0.5 }, { x: x + side, y: 5 }] }
    })
  }
  const back = players.filter(isBack).sort((a, b) => a.start.y - b.start.y)[0]
  const [wide] = players.filter(({ side, group }) => side === 'offense' && group === 'WR').sort((a, b) => Math.abs(b.start.x - middle) - Math.abs(a.start.x - middle))
  if (!quarterback || !back || !wide) return players
  const side = Math.sign(wide.start.x - middle) || 1
  // Narrow fields have less room to run around in.
  const wider = fieldWidth / FIELD_WIDTH
  const at = (x: number, y: number) => ({ x: Math.round(Math.min(fieldWidth - 1, Math.max(1, x)) * 100) / 100, y })
  const change = (id: string, to: Partial<DraftPlayer>) => (list: DraftPlayer[]) => list.map((player) => (player.id === id ? { ...player, ...to } : player))
  const named = (player: DraftPlayer, name: string) => treesFor(player, fieldWidth).flatMap(({ presets }) => presets).find((preset) => preset.name === name)
  const [bx, qx, qy] = [back.start.x, quarterback.start.x, quarterback.start.y]

  if (trick === 'zone read') {
    const keep = change(quarterback.id, { points: named(quarterback, 'Off tackle left')?.points ?? [at(qx - 6 * wider, 0), at(qx - 8 * wider, 12)], pathType: 'route' })
    return setDecide(keep(players), { key: 'end', then: 'keep' })
  }
  if (trick === 'rpo') {
    const throwing = change(wide.id, { points: named(wide, 'Slant')?.points ?? [], pathType: 'route' })
    return setDecide(throwing(players), { key: 'backer', then: 'throw' }, wide.id)
  }
  if (trick === 'reverse') {
    // The back crosses in front of the quarterback, so the handoff is a short one. Then it goes to
    // whoever is closest on that side, since they have the least ground to cover.
    const receivers = players
      .filter(({ side: team, group }) => team === 'offense' && group === 'WR')
      .sort((a, b) => Math.abs(a.start.x - middle) - Math.abs(b.start.x - middle))
    const across = Math.sign(qx - bx)
    const runner = receivers.find(({ start }) => Math.sign(start.x - middle) === across) ?? receivers[0]
    const side = Math.sign(runner.start.x - middle) || 1
    const first = change(back.id, { points: [at(bx + side * 6 * wider, -5), at(bx + side * 11 * wider, -4)], pathType: 'route' })
    const second = change(runner.id, {
      points: [at(runner.start.x - side * 2 * wider, -4.5), at(middle, -6.5), at(middle - side * 10 * wider, -3), at(middle - side * 13 * wider, 3), at(middle - side * 14 * wider, 14)],
      pathType: 'route',
      speed: 'fast',
    })
    return setSteps(second(first(players)), [{ id: back.id, how: 'hand' }, { id: runner.id, how: 'hand' }])
  }
  if (trick === 'flicker') {
    const turn = change(back.id, { points: [at(bx + (qx - bx) * 0.7, qy - 0.4), at(bx + (qx - bx) * 0.7, -2.2)], pathType: 'route', read: undefined })
    return setSteps(turn(players), [{ id: back.id, how: 'hand' }, { id: quarterback.id, how: 'pitch' }])
  }
  const roll = change(back.id, { points: [at(bx + side * 5 * wider, qy - 1), at(bx + side * 9 * wider, qy)], pathType: 'route', read: undefined })
  const still = change(quarterback.id, { points: [] })
  return endWithThrow(setSteps(still(roll(players)), [{ id: back.id, how: 'pitch' }]), wide.id)
}

// Numbers the receivers in the order the concept is read, starting on the busier side.
function withReads(players: DraftPlayer[], { reads = [] }: Concept, fieldWidth: number): DraftPlayer[] {
  const isLeft = ({ start }: DraftPlayer) => start.x < fieldWidth / 2
  const catchers = players.filter((player) => isReceiver(player) || isBack(player))
  const lefts = catchers.filter((player) => isReceiver(player) && isLeft(player)).length
  const isBusyLeft = lefts > catchers.filter(isReceiver).length - lefts
  const order: string[] = []
  for (const route of reads) {
    const next = catchers
      .filter((player) => !order.includes(player.id) && routeName({ ...player, path: [player.start, ...player.points].map((at, time) => ({ ...at, time })) }, fieldWidth) === route)
      .sort((a, b) => Number(isLeft(b) === isBusyLeft) - Number(isLeft(a) === isBusyLeft) || Number(isBack(a)) - Number(isBack(b)))[0]
    if (next) order.push(next.id)
  }
  // Two receivers on the same route still make a first and a second read.
  if (order.length === 1) {
    const other = catchers.find((player) => isReceiver(player) && player.points.length > 0 && !order.includes(player.id))
    if (other) order.push(other.id)
  }
  return players.map((player) => (order.includes(player.id) ? { ...player, read: order.indexOf(player.id) + 1 } : player))
}
