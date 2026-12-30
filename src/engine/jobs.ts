import type { Group, Play, Player, Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { shapeOf } from './curve'
import { kickJob } from './kicks'
import { ELEVEN, SMALL_TEAM } from './league'
import { HOW, techniquesOf } from './line'
import { pathLength, waitOf } from './motion'
import { routeName } from './routeName'

// The middle of the field, and how close to it "inside" and "outside" mean nothing.
type Middle = { x: number; near: number }

function middleOf({ fieldWidth = FIELD_WIDTH }: Play): Middle {
  return { x: fieldWidth / 2, near: fieldWidth * 0.13 }
}

const NAMES: Record<Group, { any: string; byLabel?: Record<string, string> }> = {
  QB: { any: 'Quarterback', byLabel: { P: 'Punter' } },
  RB: { any: 'Running back', byLabel: { F: 'Fullback', K: 'Kicker', PP: 'Personal protector' } },
  WR: { any: 'Receiver', byLabel: { GN: 'Gunner', ...Object.fromEntries(['L1', 'L2', 'L3', 'L4', 'L5', 'R1', 'R2', 'R3', 'R4', 'R5'].map((label) => [label, `Coverage, ${label}`])) } },
  TE: { any: 'Tight end' },
  OL: { any: 'Lineman', byLabel: { T: 'tackle', G: 'guard', C: 'Center', LS: 'Long snapper' } },
  DL: { any: 'Lineman', byLabel: { E: 'end', T: 'tackle', R: 'Rusher' } },
  LB: { any: 'Linebacker', byLabel: { S: 'Sam', M: 'Mike', W: 'Will' } },
  DB: { any: 'Defensive back', byLabel: { C: 'cornerback', SS: 'Strong safety', FS: 'Free safety', KR: 'Kick returner', PR: 'Punt returner', J: 'Jammer' } },
}

// "Left tackle", "Mike", "Receiver". Left and right are as you see the field.
type Named = Pick<Player, 'group' | 'label' | 'start'>
export function positionName({ group, label, start }: Named, teammates: Named[]): string {
  const name = NAMES[group].byLabel?.[label] ?? NAMES[group].any
  const twin = teammates.find(
    (other) => other.group === group && other.label === label && other.start.x !== start.x,
  )
  if (!twin) return name[0].toUpperCase() + name.slice(1)
  return `${start.x < twin.start.x ? 'Left' : 'Right'} ${name.toLowerCase()}`
}

const yards = (n: number) => `${n} yard${n === 1 ? '' : 's'}`

function sideways(from: Position, to: Position, middle: Middle): string {
  const right = to.x > from.x
  const crosses = (from.x - middle.x) * (to.x - middle.x) < 0
  if (crosses && Math.abs(to.x - middle.x) > 3 && Math.abs(from.x - middle.x) > 3) {
    return `across to the ${right ? 'right' : 'left'}`
  }
  if (Math.abs(from.x - middle.x) < middle.near) return right ? 'right' : 'left'
  return right === from.x < middle.x ? 'inside' : 'outside'
}

// One straight piece of a path, in words.
function move(from: Position, to: Position, isFirst: boolean, middle: Middle): string {
  const dx = Math.abs(to.x - from.x)
  const dy = to.y - from.y
  const depth = Math.round(to.y)
  const where = depth > 0 ? ` to ${yards(depth)}` : ''
  if (dx < Math.abs(dy) * 0.35) {
    if (dy > 0) return depth > 0 ? `run up${where}` : 'step up'
    return depth > 0 ? `come back${where}` : `drop back ${yards(Math.max(1, Math.round(-dy)))}`
  }
  const direction = sideways(from, to, middle)
  if (Math.abs(dy) < dx * 0.25) return `${isFirst ? 'go' : 'run'} ${direction}`
  if (dy < 0) return `${depth > 0 ? 'come back' : 'drop back'} ${direction}${where}`
  return `${isFirst ? 'angle' : 'break'} ${direction}${where}`
}

function describePath(path: Position[], middle: Middle): string {
  const moves: string[] = []
  for (let i = 1; i < path.length; i++) {
    if (Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) < 0.6) continue
    const next = move(path[i - 1], path[i], moves.length === 0, middle)
    // Still going up, so it's one long run.
    if (next.startsWith('run up to') && moves.at(-1)?.startsWith('run up to')) moves[moves.length - 1] = next
    else if (moves.at(-1) !== next) moves.push(next)
  }
  return moves.join(', then ')
}

const sentence = (text: string) => `${text[0].toUpperCase()}${text.slice(1)}.`

function blockJob({ start, path, group }: Player): string {
  const end = path.at(-1) ?? start
  const dx = end.x - start.x
  const side = dx > 0 ? 'right' : 'left'
  if (Math.abs(dx) > 5) return `Pull ${side} and block.`
  if (Math.abs(dx) > 0.7) return `Block to the ${side}.`
  return group === 'OL' ? `Block straight ahead. ${HOW['Drive block']}` : 'Block straight ahead.'
}

function defenseJob(start: Position, end: Position, middle: Middle): string {
  if (end.y < 1) return 'Rush the quarterback.'
  if (Math.hypot(end.x - start.x, end.y - start.y) < 1) return 'Hold your spot.'
  const side = Math.abs(end.x - middle.x) < middle.near ? 'middle' : end.x < middle.x ? 'left' : 'right'
  return `Cover the ${side}, ${yards(Math.round(end.y))} deep.`
}

// What a player does on this play. Built-in plays say it themselves. For a
// coach's own play it's read from the drawing.
export function jobOf(player: Player, play: Play): string {
  const { motion, option, start, job } = player
  const wait = job ? 0 : waitOf(player)
  const first = `${wait > 0 ? `Wait ${wait === 0.5 ? 'half a second' : `${wait} second${wait === 1 ? '' : 's'}`}. ` : ''}${mainJob(player, play)}`
  const moved = motion && !job && player.side === 'offense' ? `Go in motion to the ${start.x > motion.x ? 'right' : 'left'}. ${first}` : first
  if (!option) return moved
  const second = mainJob({ ...player, job: undefined, path: option.path, drawn: option.drawn, pathType: option.pathType }, play)
  return `${moved} ${readName(option)}: ${second[0].toLowerCase()}${second.slice(1)}`
}

// "If it's man", or the coach's own read.
export function readName({ when, read }: Pick<NonNullable<Player['option']>, 'when' | 'read'>): string {
  if (when === 'man') return 'If it’s man'
  if (when === 'zone') return 'If it’s zone'
  if (when === 'blitz') return 'If they blitz'
  if (when === 'press') return 'If the defender is up close'
  if (when === 'off') return 'If the defender plays off'
  return read?.trim() ? `If ${read.trim()}` : 'Option'
}

// What he does with the ball when it changes hands more than once.
function ballJob({ id, group }: Player, { moves = [], players, passTo }: Play): string {
  const label = (other?: string) => players.find((player) => player.id === other)?.label ?? '?'
  const gets = moves.findIndex(({ to }) => to === id)
  if (gets < 0 && group !== 'QB') return ''
  if (moves[gets]?.how === 'fake') return 'Fake taking the ball and run hard, like you have it.'
  if (moves.length === 0) return ''
  const isHis = (i: number) => (moves.slice(0, i).findLast(({ how }) => how !== 'fake')?.to ?? players.find((player) => player.group === 'QB')?.id) === id
  const gives = moves.flatMap(({ to, how }, i) => (isHis(i) ? [`${how === 'fake' ? 'fake it to' : how === 'pitch' ? 'pitch it to' : 'hand it to'} ${label(to)}`] : []))
  const isLast = moves.findLast(({ how }) => how !== 'fake')?.to === id
  const said = [
    group !== 'QB' && (moves[gets].how === 'pitch' ? 'catch the pitch' : 'take the handoff'),
    ...gives,
    isLast && gives.length > 0 && 'get it back',
    isLast && passTo && `throw it to ${label(passTo)}`,
  ].filter(Boolean).join(', then ')
  return said && `${said[0].toUpperCase()}${said.slice(1)}.`
}

function mainJob(player: Player, play: Play): string {
  const { id, group, side, pathType, start, path, job, covers, takes } = player
  if (job) return job
  const onKick = kickJob(player, play)
  if (onKick) return onKick
  if (player.pushes) return 'Get right behind the quarterback, stay low and push.'
  if (side === 'defense' && play.rushers?.includes(id)) {
    const technique = techniquesOf(play, false).get(id)
    return technique ? `${technique}. ${HOW[technique]}` : 'Rush the quarterback.'
  }
  if (covers === 'man') {
    return takes
      ? `Man coverage on ${takes.label}. Stay with ${takes.label} wherever ${takes.label} goes.`
      : 'Man coverage. Stay with your receiver.'
  }
  if (covers) return defenseJob(start, covers, middleOf(play))
  if (side === 'defense') return defenseJob(start, path.at(-1) ?? start, middleOf(play))
  if (takes && (pathType === 'block' || (group === 'OL' && path.length === 0))) {
    const how = path.length > 0 ? blockJob(player) : play.ballCarrier ? 'Get your hands inside and drive them out of the way.' : 'Stay between them and the quarterback.'
    return `Your block: ${takes.name}. ${how}`
  }
  if (pathType === 'block' && (group !== 'OL' || path.length > 0)) return blockJob(player)
  const moves = pathLength(path) < 1 ? '' : describePath(player.drawn ? shapeOf(start, player.drawn) : path, middleOf(play))
  if (play.decide && group === 'QB') {
    const back = play.players.find((other) => other.id === play.ballCarrier)?.label
    return `Watch ${play.decide.key === 'end' ? 'the unblocked end' : 'the linebacker'}. If they go after ${back}, ${play.decide.then === 'keep' ? 'keep it' : 'throw it'}. If not, hand it off.`
  }
  const handled = ballJob(player, play)
  if (handled) return `${handled}${moves && ` ${sentence(moves)}`}`
  if (id === play.ballCarrier) return `Take the ball${moves && `, ${moves}`}.`
  const route = routeName(player, play.fieldWidth)
  if (moves && !route && play.kind === 'play-action' && (group === 'RB' || group === 'QB')) {
    return group === 'QB' ? `Fake the handoff. ${sentence(moves)}` : 'Fake taking the ball and run hard, like you have it.'
  }
  if (moves) return route ? `${route} route. ${sentence(moves)}` : sentence(moves)
  if (player.label === 'C' && group === 'OL' && (play.teamSize ?? ELEVEN) <= SMALL_TEAM) return 'Snap the ball.'
  if (group !== 'OL') return group === 'QB' && play.ballCarrier ? 'Hand it off, then get out of the way.' : 'Hold your spot.'
  const technique = techniquesOf(play, false).get(id)
  return technique && technique !== 'Snap' ? `Pass block. ${HOW[technique]}` : 'Pass block.'
}

export type Job = { players: Player[]; text: string }

// Everyone on the side being taught, with neighbors who share a job together.
// The people with the ball come first, the line last.
export function jobsOf(play: Play): Job[] {
  const side = play.category === 'special-teams' ? (play.kick?.side ?? 'offense') : play.category
  const order: Group[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB']
  const taught = play.players
    .filter((player) => player.side === side)
    .sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) || a.start.x - b.start.x)
  const jobs: Job[] = []
  for (const player of taught) {
    const text = jobOf(player, play)
    const same = jobs.find((job) => job.text === text && job.players[0].group === player.group)
    if (same) same.players.push(player)
    else jobs.push({ players: [player], text })
  }
  return jobs
}
