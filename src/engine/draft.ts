import type { DefenderJob, Draft, DraftPlayer, Speed } from '../types/draft'
import type { Category, Group, PathPoint, Play, Player, Position, Side } from '../types/play'
import type { League } from '../types/league'
import { FIELD_WIDTH } from './coords'
import { DEFAULT_LEAGUE, SMALL_TEAM } from './league'
import { rushesByPath } from './matchup'
import { pathLength } from './motion'
import type { Zone } from './zones'

export const GROUPS: Record<Side, Group[]> = {
  offense: ['QB', 'RB', 'WR', 'TE', 'OL'],
  defense: ['DL', 'LB', 'DB'],
}

// Labels handed out in order as players are added. Linemen go left to right.
const LABELS: Record<Group, string[]> = {
  QB: ['Q'],
  RB: ['R', 'F'],
  WR: ['X', 'Z', 'H', 'W'],
  TE: ['Y', 'U'],
  OL: ['T', 'G', 'C', 'G', 'T'],
  DL: ['E', 'T', 'T', 'E'],
  LB: ['M', 'S', 'W'],
  DB: ['C', 'C', 'FS', 'SS', 'N'],
}

// Small teams start with a center, and flag football's one rusher.
const SMALL_TEAM_LABELS: Record<Group, string[]> = {
  ...LABELS,
  OL: ['C', 'G', 'G'],
  DL: ['R', 'E', 'T', 'E'],
}

// Eight-player lines have no tackles.
const EIGHT_LABELS: Record<Group, string[]> = { ...LABELS, OL: ['G', 'C', 'G', 'T', 'T'] }

function labelsFor(group: Group, teamSize: number): string[] {
  if (teamSize <= SMALL_TEAM) return SMALL_TEAM_LABELS[group]
  return (teamSize === 8 ? EIGHT_LABELS : LABELS)[group]
}

const YARDS_PER_SECOND: Record<Speed, number> = { slow: 4, normal: 6, fast: 7.5 }

const SNAP = 0.5
const EDGE = 1
// The deepest a player can be drawn, just inside what a saved play allows.
const BACK_LIMIT = -14
const FRONT_LIMIT = 39

// The part of the field on screen, in yards.
export type Visible = { back: number; front: number }

export function newDraft(
  id: string,
  league: League = DEFAULT_LEAGUE,
  category: Category = 'offense',
): Draft {
  const { playersPerSide: teamSize, fieldWidth } = league
  return { id, name: '', description: '', category, teamSize, fieldWidth, players: [] }
}

export function sideOf(group: Group): Side {
  return GROUPS.offense.includes(group) ? 'offense' : 'defense'
}

export function countSide(players: DraftPlayer[], side: Side): number {
  return players.filter((player) => player.side === side).length
}

// Rounds to the nearest half yard and keeps the whole marker on the field, and
// on screen if told what's visible.
export function snapToField(
  { x, y }: Position,
  visible?: Visible,
  fieldWidth = FIELD_WIDTH,
): Position {
  const back = Math.max(BACK_LIMIT, visible ? visible.back + EDGE : BACK_LIMIT)
  const front = Math.min(FRONT_LIMIT, visible ? visible.front - EDGE : FRONT_LIMIT)
  const snap = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Math.round(value / SNAP) * SNAP))
  return {
    x: snap(x, EDGE, fieldWidth - EDGE),
    y: snap(y, back, front),
  }
}

function distance(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function isSamePosition(a: Position, b: Position): boolean {
  return a.x === b.x && a.y === b.y
}

// Moves a player and carries his path along with him.
export function movePlayer(
  player: DraftPlayer,
  start: Position,
  fieldWidth = FIELD_WIDTH,
): DraftPlayer {
  const dx = start.x - player.start.x
  const dy = start.y - player.start.y
  return {
    ...player,
    start,
    points: player.points.map(({ x, y }) =>
      snapToField({ x: x + dx, y: y + dy }, undefined, fieldWidth),
    ),
  }
}

export function movePoint(player: DraftPlayer, index: number, to: Position): DraftPlayer {
  return { ...player, points: player.points.map((point, i) => (i === index ? to : point)) }
}

// The middle of a zone stays past the line, on the field.
export function moveZone(player: DraftPlayer, to: Position): DraftPlayer {
  return { ...player, zone: { x: to.x, y: Math.max(1, to.y) } }
}

// Gives a defender a job. A new zone starts just in front of where he lines up.
export function giveJob(player: DraftPlayer, job: DefenderJob, fieldWidth = FIELD_WIDTH): DraftPlayer {
  if (job !== 'zone' || player.zone) return { ...player, job }
  const { x, y } = player.start
  return { ...player, job, zone: snapToField({ x, y: Math.max(5, y + 2.5) }, undefined, fieldWidth) }
}

// Where he runs: the path as drawn, or straight to his zone if nothing is drawn.
export function pointsOf({ points, job, zone }: DraftPlayer): Position[] {
  return points.length === 0 && job === 'zone' && zone ? [zone] : points
}

// How far past the end of a path its handle sits, in yards.
const HANDLE = 3.5

// The handle that is dragged to add to a path. It points the way he's already going.
// Zone and man defenders have none until something is drawn.
export function handleOf(player: DraftPlayer, front: number, fieldWidth = FIELD_WIDTH): Position | null {
  const { start, points, job, side } = player
  if (points.length === 0 && (job === 'zone' || job === 'man')) return null
  const end = points.at(-1) ?? start
  const from = points.length > 0 ? (points.at(-2) ?? start) : { x: end.x, y: end.y + (side === 'offense' ? -1 : 1) }
  const length = distance(from, end) || 1
  const at = snapToField(
    { x: end.x + ((end.x - from.x) / length) * HANDLE, y: end.y + ((end.y - from.y) / length) * HANDLE },
    { back: BACK_LIMIT, front },
    fieldWidth,
  )
  if (distance(at, end) >= HANDLE - 1) return at
  // No room at the edge of the field, so it goes toward the middle.
  return { x: end.x + (end.x < fieldWidth / 2 ? HANDLE : -HANDLE), y: Math.min(end.y, front - EDGE) }
}

// A player, his zone, the handle that adds to his path, or one of his path's points.
export type Part = 'start' | 'zone' | 'handle' | number
export type Target = { player: DraftPlayer; part: Part }

export function positionOf({ player, part }: Target, handle: Position | null): Position {
  if (part === 'zone') return player.zone ?? player.start
  if (part === 'handle') return handle ?? player.start
  return part === 'start' ? player.start : player.points[part]
}

// What a click or tap landed on: the nearest player, or a part of the selected one.
export function findTarget(
  players: DraftPlayer[],
  selectedId: string | null,
  at: Position,
  radius: number,
  handle: Position | null = null,
): Target | null {
  let best: Target | null = null
  let bestDistance = radius
  const consider = (position: Position, target: Target) => {
    const d = distance(position, at)
    if (d <= bestDistance) {
      best = target
      bestDistance = d
    }
  }
  for (const player of players) consider(player.start, { player, part: 'start' })
  const selected = players.find((player) => player.id === selectedId)
  selected?.points.forEach((point, part) => consider(point, { player: selected, part }))
  if (selected?.job === 'zone' && selected.zone) consider(selected.zone, { player: selected, part: 'zone' })
  if (selected && handle) consider(handle, { player: selected, part: 'handle' })
  return best
}

// The zone defender whose bubble was tapped. The selected one wins where two overlap.
export function findZone(
  players: DraftPlayer[],
  zones: Zone[],
  selectedId: string | null,
  at: Position,
): Target | null {
  const hit = zones
    .filter(({ center, rx, ry }) => Math.hypot((at.x - center.x) / rx, (at.y - center.y) / ry) <= 1)
    .sort(
      (a, b) =>
        Number(b.playerId === selectedId) - Number(a.playerId === selectedId) ||
        distance(a.center, at) - distance(b.center, at),
    )[0]
  const player = players.find(({ id }) => id === hit?.playerId)
  return player ? { player, part: 'zone' } : null
}

const lastIdOf = (players: DraftPlayer[]) =>
  Math.max(0, ...players.map((player) => Number(player.id.slice(1)) || 0))

type LinedUp = Pick<DraftPlayer, 'label' | 'group' | 'start' | 'job' | 'zone'> & Partial<DraftPlayer>

// Adds a whole group at once, each with an id of his own.
export function addLineUp(players: DraftPlayer[], group: LinedUp[]): DraftPlayer[] {
  const lastId = lastIdOf(players)
  return [
    ...players,
    ...group.map((player, i) => ({
      points: [],
      pathType: 'route' as const,
      speed: 'normal' as const,
      hot: false,
      ...player,
      id: `p${lastId + i + 1}`,
      side: sideOf(player.group),
    })),
  ]
}

export function createPlayer(
  players: DraftPlayer[],
  group: Group,
  start: Position,
  teamSize = 11,
): DraftPlayer {
  const labels = labelsFor(group, teamSize)
  const unused = [...labels]
  for (const player of players) {
    const used = player.group === group ? unused.indexOf(player.label) : -1
    if (used !== -1) unused.splice(used, 1)
  }
  return {
    id: `p${lastIdOf(players) + 1}`,
    label: unused[0] ?? labels[0],
    side: sideOf(group),
    group,
    start,
    points: [],
    pathType: 'route',
    speed: 'normal',
    hot: false,
  }
}

// Works out when a player reaches each point, from how fast he runs.
export function timedPath(player: DraftPlayer): PathPoint[] {
  const { start, speed } = player
  const path: PathPoint[] = [{ ...start, time: 0 }]
  let time = 0
  for (const point of pointsOf(player)) {
    const from = path[path.length - 1]
    const arrives = time + distance(from, point) / YARDS_PER_SECOND[speed]
    const rounded = Math.round(arrives * 100) / 100
    // The same spot again, or too small a step to take any time.
    if (rounded <= from.time) continue
    time = arrives
    path.push({ ...point, time: rounded })
  }
  return path.length > 1 ? path : []
}

export function draftToPlay(draft: Draft): Play {
  const { id, name, description, category, teamSize, fieldWidth, players } = draft
  // Once anyone has a job, the rushers are listed. Until then the paths say who rushes.
  const hasJobs = players.some(({ side, job }) => side === 'defense' && job)
  const rushes = (player: DraftPlayer) =>
    player.side === 'defense' &&
    (player.job ? player.job === 'rush' : rushesByPath({ group: player.group, path: timedPath(player) }))
  return {
    id,
    version: 1,
    name: name.trim() || 'Untitled play',
    category,
    teamSize,
    fieldWidth,
    description: description.trim() || undefined,
    hotReceiver: players.find((player) => player.hot)?.id,
    rushers: hasJobs ? players.filter(rushes).map((player) => player.id) : undefined,
    players: players.map((player) => ({
      id: player.id,
      label: player.label.trim() || '?',
      side: player.side,
      group: player.group,
      pathType: player.pathType,
      covers: player.job === 'man' ? 'man' : player.job === 'zone' ? player.zone : undefined,
      start: player.start,
      path: timedPath(player),
    })),
  }
}

// A defender's job in the editor's terms.
export function defenderJob(player: Player, play: Play): Pick<DraftPlayer, 'job' | 'zone'> {
  if (player.side !== 'defense') return {}
  if (play.rushers?.includes(player.id)) return { job: 'rush' }
  if (player.covers === 'man') return { job: 'man' }
  return player.covers ? { job: 'zone', zone: player.covers } : {}
}

function speedOf({ path }: Player): Speed {
  const time = path.at(-1)?.time
  if (!time) return 'normal'
  const pace = pathLength(path) / time
  const speeds = Object.keys(YARDS_PER_SECOND) as Speed[]
  return speeds.sort((a, b) => Math.abs(YARDS_PER_SECOND[a] - pace) - Math.abs(YARDS_PER_SECOND[b] - pace))[0]
}

// A drawing that starts as a copy of a play. Only the side being taught comes along.
export function playToDraft(play: Play, id: string): Draft {
  const side: Side = play.category === 'defense' ? 'defense' : 'offense'
  return {
    ...newDraft(id, undefined, play.category),
    name: `${play.name} copy`.slice(0, 40),
    description: (play.description ?? '').slice(0, 100),
    players: addLineUp(
      [],
      play.players
        .filter((player) => player.side === side)
        .map((player) => ({
          label: player.label,
          group: player.group,
          start: player.start,
          // A zone defender's path was drawn against one offense. In a copy he follows his zone.
          points: defenderJob(player, play).job === 'zone' ? [] : player.path.slice(1).map(({ x, y }) => ({ x, y })),
          pathType: player.pathType ?? 'route',
          speed: speedOf(player),
          hot: player.id === play.hotReceiver,
          ...defenderJob(player, play),
        })),
    ),
  }
}
