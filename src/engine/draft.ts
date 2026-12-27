import type { Draft, DraftPlayer, Speed } from '../types/draft'
import type { Category, Group, PathPoint, Play, Position, Side } from '../types/play'
import type { League } from '../types/league'
import { FIELD_WIDTH } from './coords'
import { DEFAULT_LEAGUE, SMALL_TEAM } from './league'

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

export type Target = { player: DraftPlayer; pointIndex: number | null }

// What a click or tap landed on: the nearest player, or a path point of the selected one.
export function findTarget(
  players: DraftPlayer[],
  selectedId: string | null,
  at: Position,
  radius: number,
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
  for (const player of players) consider(player.start, { player, pointIndex: null })
  const selected = players.find((player) => player.id === selectedId)
  selected?.points.forEach((point, pointIndex) =>
    consider(point, { player: selected, pointIndex }),
  )
  return best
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
  const lastId = Math.max(0, ...players.map((player) => Number(player.id.slice(1)) || 0))
  return {
    id: `p${lastId + 1}`,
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
export function timedPath({ start, points, speed }: DraftPlayer): PathPoint[] {
  const path: PathPoint[] = [{ ...start, time: 0 }]
  let time = 0
  for (const point of points) {
    const from = path[path.length - 1]
    if (isSamePosition(from, point)) continue
    time += distance(from, point) / YARDS_PER_SECOND[speed]
    path.push({ ...point, time: Math.round(time * 100) / 100 })
  }
  return path.length > 1 ? path : []
}

export function draftToPlay(draft: Draft): Play {
  const { id, name, description, category, teamSize, fieldWidth, players } = draft
  return {
    id,
    version: 1,
    name: name.trim() || 'Untitled play',
    category,
    teamSize,
    fieldWidth,
    description: description.trim() || undefined,
    hotReceiver: players.find((player) => player.hot)?.id,
    players: players.map((player) => ({
      id: player.id,
      label: player.label.trim() || '?',
      side: player.side,
      group: player.group,
      pathType: player.pathType,
      start: player.start,
      path: timedPath(player),
    })),
  }
}
