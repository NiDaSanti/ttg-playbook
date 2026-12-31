import type { Play, Player, Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { ELEVEN, SMALL_TEAM } from './league'
import { pathLength, playDuration, positionAt } from './motion'

// What the two lines do. The matchup decides who wins. This is how it looks, and what
// each technique is called.

export type Technique =
  | 'Kick slide' | 'Slide' | 'Pass set' | 'Drive block' | 'Reach block' | 'Down block' | 'Pull' | 'Snap'
  | 'Speed rush' | 'Bull rush' | 'Swim move' | 'Set the edge' | 'Hold the gap' | 'Blitz' | 'Drop back'

// How to do each one, told to the player.
export const HOW: Record<Technique, string> = {
  'Kick slide': 'Kick back and out, and stay between the edge rusher and the quarterback.',
  Slide: 'Step sideways with the whole line and block whoever comes into your gap.',
  'Pass set': 'Step back, stay square and don’t get pushed into the quarterback.',
  'Drive block': 'Fire out low, get your hands inside and drive your feet.',
  'Reach block': 'Step sideways first, get your body around the defender and seal off that side.',
  'Down block': 'Block away from the run and move the defender out of the hole.',
  Pull: 'Leave your spot, run behind the line and block the first defender you see.',
  Snap: 'Snap the ball.',
  'Speed rush': 'Get off the ball fast, bend around the outside and don’t let the quarterback escape.',
  'Bull rush': 'Hands inside, and push your blocker straight back into the quarterback.',
  'Swim move': 'Get your blocker leaning, then swing your arm over the top and go past.',
  'Set the edge': 'Stay outside and turn the runner back to the middle.',
  'Hold the gap': 'Don’t get moved. Keep your blocker busy and fill the hole.',
  Blitz: 'Time the snap and hit your gap at full speed.',
  'Drop back': 'Show a rush, then drop into coverage.',
}

const middleOf = ({ fieldWidth = FIELD_WIDTH }: Play) => fieldWidth / 2
const byX = (a: Player, b: Player) => a.start.x - b.start.x
const isBlocker = ({ side, group, pathType }: Player) => side === 'offense' && (group === 'OL' || pathType === 'block')

// Whether he goes after the ball. In a matchup the rushers aren't listed for the other team.
export function isRushing(player: Player, { rushers }: Play): boolean {
  if (player.side !== 'defense') return false
  if (rushers?.includes(player.id)) return true
  const end = player.path.at(-1)
  return !rushers && player.covers === undefined && (player.group === 'DL' || (end !== undefined && end.y < 1))
}

// The linemen who pass block without a path of their own. Flag teams don't block, so
// there it has to be asked for.
const isSet = ({ group, path, pathType }: Player, { teamSize = ELEVEN }: Play) =>
  group === 'OL' && path.length === 0 && (pathType === 'block' || teamSize > SMALL_TEAM)

// The path of a pass set: the ends kick back and out, and the middle gives a little ground.
export function passSet(player: Player, line: Player[], middle: number): Player['path'] {
  const { x, y } = player.start
  const sorted = [...line].sort(byX)
  const isEnd = line.length >= 3 && (player.id === sorted[0].id || player.id === sorted.at(-1)!.id)
  const out = Math.sign(x - middle)
  const [side, back] = isEnd ? [0.75 * out, 1.9] : [0.15 * out, 1.05]
  const at = (share: number, time: number) => ({ x: x + side * share, y: y - back * share, time })
  return [{ x, y, time: 0 }, at(0.6, 0.45), at(1, 1.1)]
}

// The rush with nobody in the way: ends go around, and the rest go through a gap.
function rushPath(player: Player, rushers: Player[], middle: number, isBlocked: boolean, last: number): Player['path'] {
  const { x, y } = player.start
  const front = rushers.filter(({ start }) => start.y < 3).sort(byX)
  const isEnd = front.length >= 2 && (player.id === front[0].id || player.id === front.at(-1)!.id)
  const side = Math.sign(x - middle) || 1
  if (isBlocked) {
    // Up to the blockers, then a slow push.
    return [
      { x, y, time: 0 },
      { x: x + (isEnd ? side * 0.5 : 0), y: -0.5, time: 0.5 },
      { x: x + (isEnd ? side * 0.2 : 0), y: isEnd ? -1.6 : -0.9, time: last },
    ]
  }
  const gate = { x: x + (isEnd ? side * 0.7 : (middle - x) * 0.12), y: Math.min(y, isEnd ? -1.6 : -0.6) }
  const goal = { x: middle + side * (isEnd ? 1.3 : 0.7), y: isEnd ? -4.6 : -3.6 }
  const reach = (from: Position, to: Position) => Math.hypot(to.x - from.x, to.y - from.y) / 5
  const first = reach({ x, y }, gate)
  return [{ x, y, time: 0 }, { ...gate, time: first }, { ...goal, time: first + reach(gate, goal) }]
}

// The play with the lines working, for watching it without an opponent. Anyone the coach
// gave a path keeps it.
export function withLineWork(play: Play, isRun: boolean): Play {
  const { players } = play
  const middle = middleOf(play)
  const line = players.filter(({ group }) => group === 'OL')
  const setting = isRun ? [] : line.filter((player) => isSet(player, play))
  const rushers = players.filter((player) => isRushing(player, play))
  const duration = playDuration(play)
  const last = duration > 1.5 ? duration : 2.6
  const hasOffense = line.length > 0
  return {
    ...play,
    players: players.map((player) => {
      if (setting.includes(player)) return { ...player, path: passSet(player, line, middle) }
      const isIdle = pathLength(player.path) < (hasOffense ? 1 : 0.1)
      // Against a run drawn by hand, they're already where they should be.
      if (rushers.includes(player) && isIdle && (!hasOffense || setting.length > 0)) {
        return { ...player, path: rushPath(player, rushers, middle, setting.length > 0, last) }
      }
      return player
    }),
  }
}

// What each lineman and rusher is doing, by name.
export function techniquesOf(play: Play, isRun: boolean): Map<string, Technique> {
  const middle = middleOf(play)
  const line = play.players.filter(({ group }) => group === 'OL').sort(byX)
  const rushers = play.players.filter((player) => isRushing(player, play)).sort(byX)
  const front = rushers.filter(({ start }) => start.y < 3)
  // Blocking away from the run is a down block, and toward it a reach.
  const carrier = play.players.find(({ id }) => id === play.ballCarrier) ?? play.players.find(({ side, group, path, pathType }) => side === 'offense' && group === 'RB' && pathType !== 'block' && path.length > 0)
  // With no run drawn yet, the run goes where the pulling lineman goes.
  const shiftOf = ({ start, path }: Player) => (path.at(-1) ?? start).x - start.x
  const isRunDrawn = carrier !== undefined && pathLength(carrier.path) > 0
  const heading = Math.sign(isRunDrawn ? carrier.path.at(-1)!.x - middle : (line.map(shiftOf).find((x) => Math.abs(x) > 4) ?? 0))
  // Everyone goes the same way in a slide. One man moving over is just following his rusher.
  const shifts = line.map(shiftOf)
  const isSlide = line.length > 1 && (shifts.every((x) => x > 1) || shifts.every((x) => x < -1))
  const found = new Map<string, Technique>()
  const isEndOf = (list: Player[], { id }: Player, least = 3) => list.length >= least && (id === list[0].id || id === list.at(-1)!.id)

  for (const player of line) {
    const { start, path } = player
    const across = path.length > 0 ? Math.max(...path.map(({ x }) => Math.abs(x - start.x))) : 0
    const end = path.at(-1) ?? start
    const isAway = (end.x - start.x) * heading < 0
    if (line.length === 1 && player.pathType !== 'block') found.set(player.id, 'Snap')
    else if (across > 4) found.set(player.id, 'Pull')
    else if (isRun && Math.abs(end.x - start.x) > 0.7) found.set(player.id, isAway ? 'Down block' : 'Reach block')
    else if (isRun) found.set(player.id, 'Drive block')
    else if (isSlide) found.set(player.id, 'Slide')
    else found.set(player.id, isEndOf(line, player) ? 'Kick slide' : 'Pass set')
  }
  const inside = front.filter((player) => !isEndOf(front, player, 2))
  for (const player of rushers) {
    if (!front.includes(player) || player.group !== 'DL') found.set(player.id, 'Blitz')
    else if (isEndOf(front, player, 2)) found.set(player.id, isRun ? 'Set the edge' : 'Speed rush')
    else found.set(player.id, isRun ? 'Hold the gap' : inside.indexOf(player) % 2 ? 'Swim move' : 'Bull rush')
  }
  for (const player of play.players) {
    if (player.group === 'DL' && !found.has(player.id)) found.set(player.id, 'Drop back')
  }
  return found
}

const REACH = 1.9
const LOCKED = 1.2
// Drawn at least this far apart, so both can be seen.
const APART = 1.55
// Before this, they're still coming out of their stance.
const GET_OFF = 0.15

const ramp = (value: number, from: number, to: number) => Math.min(1, Math.max(0, (value - from) / (to - from)))

export type Hold = {
  // How locked up he is with someone, from 0 to 1.
  grip: number
  // Which way he faces to fight, in degrees clockwise from downfield.
  angle: number
  // How far to draw him from his spot, in yards: the push back and forth, which both share,
  // and enough room that neither covers the other.
  push: Position
  // His arm going over the top.
  swim: number
  // Down in a stance.
  stance: number
}

const FREE: Hold = { grip: 0, angle: 0, push: { x: 0, y: 0 }, swim: 0, stance: 0 }

// Who's fighting whom right now, for drawing. It never changes who wins.
export function holdAt(player: Player, players: Player[], time: number, technique?: Technique): Hold {
  const isLine = player.group === 'OL' || player.group === 'DL'
  const stance = isLine ? 1 - ramp(time, 0, 0.25) : 0
  const blocks = isBlocker(player)
  if ((!blocks && player.side === 'offense') || time < GET_OFF) return stance > 0 ? { ...FREE, stance } : FREE
  const at = positionAt(player, time)
  let best: { other: Player; to: Position; away: number } | undefined
  for (const other of players) {
    if (other.side === player.side || (!blocks && !isBlocker(other))) continue
    const to = positionAt(other, time)
    const away = Math.hypot(to.x - at.x, to.y - at.y)
    if (away < REACH && (!best || away < best.away)) best = { other, to, away }
  }
  if (!best) return stance > 0 ? { ...FREE, stance } : FREE
  const { other, to, away } = best
  const grip = ramp(away, REACH, LOCKED) * ramp(time, GET_OFF, GET_OFF + 0.2)
  // The same for both, so they rock as one.
  const blocker = blocks ? player : other
  const beat = blocker.start.x * 1.7
  const rock = (Math.sin(time * 6.5 + beat) * 0.1 + Math.sin(time * 11 + beat * 2) * 0.05) * grip
  const along = blocks ? 1 : -1
  const room = (Math.max(0, APART - away) / 2) * grip
  const [ux, uy] = away > 0.01 ? [((to.x - at.x) / away) * along, ((to.y - at.y) / away) * along] : [0, along]
  const swing = (time * 0.85 + beat) % 1
  return {
    grip,
    angle: (Math.atan2(to.x - at.x, to.y - at.y) * 180) / Math.PI,
    push: { x: ux * (rock - along * room), y: uy * (rock - along * room) },
    swim: technique === 'Swim move' && swing < 0.55 ? Math.sin((swing / 0.55) * Math.PI) * grip : 0,
    stance,
  }
}

const both = (list: Player[], word: string) => (list.length > 1 ? `The ${word}s` : `The ${word}`)

// What the line does, in a sentence or two.
export function describeLine(play: Play, isRun: boolean): string | undefined {
  const names = techniquesOf(play, isRun)
  const who = (technique: Technique) => play.players.filter(({ id }) => names.get(id) === technique).sort(byX)
  if (play.category === 'defense') {
    const [ends, bulls, swims, blitzers, drops] = (['Speed rush', 'Bull rush', 'Swim move', 'Blitz', 'Drop back'] as const).map(who)
    const inside = [...bulls, ...swims]
    const said = [
      ends.length > 0 && 'The ends rush around the outside and keep the quarterback from getting out.',
      inside.length > 0 && `${inside.length > 1 ? 'The inside linemen push' : 'The lineman inside pushes'} the pocket back.`,
      blitzers.length > 0 && `${listOf(blitzers)} ${blitzers.length > 1 ? 'come' : 'comes'} from depth, so ${blitzers.length > 1 ? 'they have' : 'there’s'} a running start.`,
      drops.length > 0 && `${listOf(drops)} ${drops.length > 1 ? 'show' : 'shows'} a rush, then ${drops.length > 1 ? 'drop' : 'drops'} into coverage.`,
    ].filter(Boolean)
    return said.length > 0 ? said.join(' ') : 'Nobody rushes, so everyone covers.'
  }
  const line = play.players.filter(({ group }) => group === 'OL')
  if (line.length === 0) return undefined
  if (who('Snap').length > 0 && isRun) return 'Nobody blocks. The receivers run deep to take their defenders away from the ball.'
  if (who('Snap').length > 0) return 'Nobody blocks, so the ball has to come out before the rusher gets there.'
  const pullers = who('Pull')
  if (!isRun && pullers.length > 1) return `${listOf(pullers)} let the rush go by, then get out in front to block. Everyone else pass blocks.`
  const sliding = who('Slide')
  if (sliding.length > 1) {
    const side = sliding[0].path.at(-1)!.x < sliding[0].start.x ? 'left' : 'right'
    return `The whole line slides ${side} together, each blocking the gap on that side. The running back watches the other edge.`
  }
  if (!isRun) {
    return line.length < 3
      ? 'The center snaps it, then blocks the first rusher up the middle.'
      : `${both(who('Kick slide'), line.length > 3 ? 'tackle' : 'guard')} kick back to block the edges. The middle stays square and gives as little ground as it can.`
  }
  const reaching = who('Reach block')
  const pulling = pullers.map((player) => {
    const far = player.path.reduce((a, b) => (Math.abs(b.x - player.start.x) > Math.abs(a.x - player.start.x) ? b : a), player.start)
    return `${player.label} pulls ${far.x > player.start.x ? 'right' : 'left'} and leads the way.`
  })
  const down = who('Down block')
  return [
    ...pulling,
    reaching.length > 1 && 'The line steps sideways together and seals the defense off.',
    down.length > 0 && 'Blocks go away from the run, to open the hole.',
    line.length === 1 && 'The center snaps it and drives straight ahead. Everyone else blocks the nearest defender.',
    who('Drive block').length > 1 && 'The line fires straight out and tries to move everyone back a yard.',
  ].filter(Boolean).join(' ')
}

export function listOf(players: Pick<Player, 'label'>[]): string {
  const labels = players.map(({ label }) => label)
  return labels.length < 2 ? (labels[0] ?? '') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`
}
