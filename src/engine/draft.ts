import type { DefenderJob, Draft, DraftPlayer, Speed } from '../types/draft'
import type { Category, DrawnPoint, Group, PathPoint, Play, Player, Position, Side, Takes } from '../types/play'
import type { League } from '../types/league'
import { isInside } from './areas'
import { clamp } from './blend'
import { FIELD_WIDTH } from './coords'
import { bendOf, curvedPath, isCurved, setBend } from './curve'
import { DEFAULT_LEAGUE, SMALL_TEAM } from './league'
import { rushesByPath } from './matchup'
import { motionPath, pathLength, waitOf } from './motion'
import { decideOf, holderOf, stepsOf } from './moves'
import { targetOf } from './reads'
import { describe } from './pairs'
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
export const speedOfRunner = ({ speed }: Pick<DraftPlayer, 'speed'>): number => YARDS_PER_SECOND[speed]
const MOTION_SPEED = { jog: 6, fast: 8.5 }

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
  const { playersPerSide: teamSize, fieldWidth, format } = league
  return { id, name: '', description: '', category, teamSize, fieldWidth, format, players: [] }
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

// Changes where every point is, and the bends between them.
export const mapPoints = (points: DrawnPoint[], change: (at: Position) => Position): DrawnPoint[] =>
  points.map((point) => ({ ...point, ...change(point), ...(point.bend && { bend: change(point.bend) }) }))

// Moves a player and carries his path along with him.
export function movePlayer(
  player: DraftPlayer,
  start: Position,
  fieldWidth = FIELD_WIDTH,
): DraftPlayer {
  const dx = start.x - player.start.x
  const dy = start.y - player.start.y
  const move = (points: DrawnPoint[]) =>
    mapPoints(points, ({ x, y }) => snapToField({ x: x + dx, y: y + dy }, undefined, fieldWidth))
  return {
    ...player,
    start,
    points: move(player.points),
    option: player.option && { ...player.option, points: move(player.option.points) },
  }
}

// Moves a player to the other side of the ball. His paths turn around with him, so a
// route that broke inside still does.
export function crossOver(player: DraftPlayer, start: Position, fieldWidth = FIELD_WIDTH): DraftPlayer {
  const isAcross = (player.start.x - fieldWidth / 2) * (start.x - fieldWidth / 2) < 0
  if (!isAcross) return movePlayer(player, start, fieldWidth)
  const turn = (points: DrawnPoint[]) =>
    mapPoints(points, ({ x, y }) =>
      snapToField({ x: start.x - (x - player.start.x), y: start.y + y - player.start.y }, undefined, fieldWidth),
    )
  return {
    ...player,
    start,
    points: turn(player.points),
    option: player.option && { ...player.option, points: turn(player.option.points) },
  }
}

export type MotionKind = 'across' | 'jet' | 'short'

// Room a player needs beside a teammate, in yards.
const SPACE = 2.2

// Puts a player in motion, starting from where he lines up. With no kind, he goes back there.
export function setMotion(
  player: DraftPlayer,
  kind: MotionKind | null,
  players: DraftPlayer[],
  fieldWidth = FIELD_WIDTH,
): DraftPlayer {
  const from = player.motion ?? player.start
  const home = { x: from.x, y: from.y }
  if (!kind) return { ...crossOver(player, home, fieldWidth), motion: undefined }
  const middle = fieldWidth / 2
  const inside = from.x < middle ? 1 : -1
  // Off the line, since a player on it has to stay set.
  const y = Math.min(from.y, -2)
  let to =
    kind === 'across' ? { x: fieldWidth - from.x, y }
    : kind === 'jet' ? { x: middle - inside * 3.5, y: Math.min(y, -3) }
    : { x: from.x + inside * 6, y }
  const isTaken = () =>
    players.some((other) => other.id !== player.id && other.side === player.side && distance(other.start, to) < SPACE)
  // Someone's there already, so he stops a little closer to the ball.
  for (let i = 0; i < 6 && kind !== 'jet' && isTaken(); i++) to = { x: to.x + (to.x < middle ? 1.5 : -1.5), y }
  return {
    ...crossOver(player, snapToField(to, undefined, fieldWidth), fieldWidth),
    motion: { ...home, fast: kind === 'jet' },
  }
}

// The player as if his option were his only assignment, so it can be drawn the same way.
export const asOption = (player: DraftPlayer): DraftPlayer =>
  player.option ? { ...player, points: player.option.points, pathType: player.option.pathType } : player

// Puts what was drawn that way back in its place.
export const fromOption = (player: DraftPlayer, drawn: DraftPlayer): DraftPlayer =>
  player.option
    ? { ...player, option: { ...player.option, points: drawn.points, pathType: drawn.pathType } }
    : player

// The whole play the other way around.
export function flipPlayers(players: DraftPlayer[], fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const flip = <T extends Position>(at: T): T => ({ ...at, x: Math.round((fieldWidth - at.x) * 100) / 100 })
  const turn = ({ x, y }: Position) => flip({ x, y })
  return players.map((player) => ({
    ...player,
    start: flip(player.start),
    points: mapPoints(player.points, turn),
    zone: player.zone && flip(player.zone),
    area: player.area?.map(turn),
    motion: player.motion && flip(player.motion),
    takes: player.takes && { ...player.takes, across: 1 - player.takes.across },
    option: player.option && { ...player.option, points: mapPoints(player.option.points, turn) },
  }))
}

export function movePoint(player: DraftPlayer, index: number, to: Position): DraftPlayer {
  const from = player.points[index]
  const [dx, dy] = [(to.x - from.x) / 2, (to.y - from.y) / 2]
  return {
    ...player,
    points: player.points.map((point, i) => {
      // The bends on both sides come along, so they keep their shape.
      const bend = point.bend && (i === index || i === index + 1) ? snapToField({ x: point.bend.x + dx, y: point.bend.y + dy }) : point.bend
      return { ...point, ...(i === index && { x: to.x, y: to.y }), ...(bend && { bend }) }
    }),
  }
}

// Gives the same route, the other way around, to whoever lines up across from him.
export function mirrorMate(players: DraftPlayer[], player: DraftPlayer, fieldWidth = FIELD_WIDTH): DraftPlayer | undefined {
  const middle = fieldWidth / 2
  const side = Math.sign(player.start.x - middle)
  const off = (other: DraftPlayer) => Math.abs(fieldWidth - other.start.x - player.start.x)
  const isReceiver = ({ side: team, group }: DraftPlayer) => team === 'offense' && (group === 'WR' || group === 'TE')
  if (!isReceiver(player)) return undefined
  return players.filter((other) => isReceiver(other) && Math.sign(other.start.x - middle) === -side).sort((a, b) => off(a) - off(b))[0]
}

export function mirrorTo(player: DraftPlayer, mate: DraftPlayer, fieldWidth = FIELD_WIDTH): DraftPlayer {
  const turn = ({ x, y }: Position) => snapToField({ x: mate.start.x - (x - player.start.x), y }, undefined, fieldWidth)
  return { ...mate, points: mapPoints(player.points, turn), pathType: player.pathType, speed: player.speed, wait: player.wait, carries: false }
}

// The middle of a zone stays past the line, on the field.
export function moveZone(player: DraftPlayer, to: Position, fieldWidth = FIELD_WIDTH): DraftPlayer {
  const zone = { x: to.x, y: Math.max(1, to.y) }
  if (!player.area) return { ...player, zone }
  // A drawn outline comes along whole, so it stops when any edge gets to the end of the field.
  const from = player.zone ?? player.start
  const [xs, ys] = [player.area.map(({ x }) => x), player.area.map(({ y }) => y)]
  const dx = clamp(zone.x - from.x, -Math.min(...xs), fieldWidth - Math.max(...xs))
  const dy = clamp(zone.y - from.y, -Math.min(...ys), FRONT_LIMIT - Math.max(...ys))
  const move = ({ x, y }: Position) => ({ x: round(x + dx), y: round(y + dy) })
  return { ...player, zone: move(from), area: player.area.map(move) }
}

const round = (value: number) => Math.round(value * 100) / 100

// Gives a defender a job. A new zone starts just in front of where he lines up.
export function giveJob(player: DraftPlayer, job: DefenderJob, fieldWidth = FIELD_WIDTH): DraftPlayer {
  if (job !== 'zone' || player.zone) return { ...player, job }
  const { x, y } = player.start
  return { ...player, job, zone: snapToField({ x, y: Math.max(5, y + 2.5) }, undefined, fieldWidth) }
}

// Whether he goes after the ball. Until a coach gives him a job, his path says so.
export const isRushing = ({ side, group, job, start, points }: DraftPlayer): boolean =>
  side === 'defense' &&
  (job ? job === 'rush' : rushesByPath({ group, path: points.length > 0 ? [start, ...points].map((at, time) => ({ ...at, time })) : [] }))

export const isBlocking = ({ side, group, pathType, points }: DraftPlayer): boolean =>
  side === 'offense' && (pathType === 'block' || (group === 'OL' && points.length === 0))

// Who he's matched up with. It's kept when his job changes, in case it changes back.
export const takesOf = (player: DraftPlayer): Takes | undefined =>
  (player.side === 'defense' ? player.job === 'man' : isBlocking(player)) ? player.takes : undefined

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

// A player, his zone, where his motion begins, the handle that adds to his path, or one of his path's points.
// `leg` is the way to one of those points, which can be bent.
export type Part = 'start' | 'zone' | 'motion' | 'handle' | number | { leg: number }
export type Target = { player: DraftPlayer; part: Part }

export function positionOf({ player, part }: Target, handle: Position | null): Position {
  if (part === 'zone') return player.zone ?? player.start
  if (part === 'motion') return player.motion ?? player.start
  if (part === 'handle') return handle ?? player.start
  if (typeof part === 'object') return bendOf(player.start, player.points, part.leg)
  return part === 'start' ? player.start : player.points[part]
}

// Stretches long enough to have something to grab in the middle.
const LONG_LEG = 3
export const legsOf = ({ start, points }: DraftPlayer): number[] =>
  points.flatMap((point, i) => (distance(points[i - 1] ?? start, point) >= LONG_LEG ? [i] : []))

export const bendLeg = (player: DraftPlayer, leg: number, to: Position): DraftPlayer => ({
  ...player,
  points: setBend(player.start, player.points, leg, to),
})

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
  // Points win where a finger could mean either.
  if (selected && best === null) {
    legsOf(selected).forEach((leg) => consider(bendOf(selected.start, selected.points, leg), { player: selected, part: { leg } }))
  }
  if (selected?.job === 'zone' && selected.zone) consider(selected.zone, { player: selected, part: 'zone' })
  if (selected?.motion) consider(selected.motion, { player: selected, part: 'motion' })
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
    .filter(({ center, rx, ry, outline }) => outline ? isInside(outline, at) : Math.hypot((at.x - center.x) / rx, (at.y - center.y) / ry) <= 1)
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

export type LinedUp = Pick<DraftPlayer, 'label' | 'group' | 'start' | 'job' | 'zone'> & Partial<DraftPlayer>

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
  const wait = player.side === 'offense' ? (player.wait ?? 0) : 0
  let time = wait
  if (wait > 0) path.push({ ...start, time: wait })
  for (const point of curvedPath(start, pointsOf(player)).slice(1)) {
    const from = path[path.length - 1]
    const arrives = time + distance(from, point) / YARDS_PER_SECOND[speed]
    const rounded = Math.round(arrives * 100) / 100
    // The same spot again, or too small a step to take any time.
    if (rounded <= from.time) continue
    time = arrives
    path.push({ ...point, time: rounded })
  }
  return path.length > (wait > 0 ? 2 : 1) ? path : []
}

export function draftToPlay(draft: Draft): Play {
  const { id, name, description, category, teamSize, fieldWidth } = draft
  // Everything finds players by id, so if a damaged save has one twice, the first one counts.
  const ids = new Set<string>()
  const players = draft.players.filter((player) => !ids.has(player.id) && ids.add(player.id))
  // Once anyone has a job, the rushers are listed. Until then the paths say who rushes.
  const hasJobs = players.some(({ side, job }) => side === 'defense' && job)
  const rushes = (player: DraftPlayer) =>
    player.side === 'defense' &&
    (player.job ? player.job === 'rush' : rushesByPath({ group: player.group, path: timedPath(player) }))
  // Read again each time, since the other player can be moved or given another letter.
  // With the throw picked, there's nothing left to read. The order is kept in the draft.
  const target = targetOf(players, teamSize)
  const steps = stepsOf(players)
  const holder = holderOf(players)
  // Whoever ends up with it runs, if there's nobody to throw to.
  const carrier = players.find((player) => player.carries && player.side === 'offense') ?? (holder?.group === 'QB' || target ? undefined : holder)
  const decide = decideOf(players)
  // A plain handoff needs nothing more said.
  const isPlain = steps.length === 1 && steps[0].how === 'hand' && steps[0].player === carrier
  const matched = (player: DraftPlayer): Takes | undefined => {
    const takes = takesOf(player)
    const target = players.find((other) => other.id === takes?.id)
    return target ? describe(target, players, fieldWidth) : takes
  }
  return {
    id,
    version: 1,
    name: name.trim() || 'Untitled play',
    category,
    teamSize,
    fieldWidth,
    description: description.trim() || undefined,
    goodOn: draft.goodOn?.length ? draft.goodOn : undefined,
    notes: draft.notes?.some(({ text }) => text.trim()) ? draft.notes.filter(({ text }) => text.trim()) : undefined,
    hotReceiver: target ? undefined : players.find((player) => player.hot)?.id,
    passTo: target?.id,
    reads: target ? [target.id] : readsFrom(players),
    ballCarrier: carrier?.id,
    moves: steps.length > 0 && !isPlain ? steps.map(({ player, how }) => ({ to: player.id, how })) : undefined,
    decide: decide?.then === 'throw' && !target ? undefined : decide,
    ...(draft.kick && { kick: draft.kick }),
    rushers: hasJobs ? players.filter(rushes).map((player) => player.id) : undefined,
    players: players.map((player) => ({
      id: player.id,
      label: player.label.trim() || '?',
      side: player.side,
      group: player.group,
      pathType: player.pathType,
      covers: player.job === 'man' ? 'man' : player.job === 'zone' ? player.zone : undefined,
      job: player.note?.trim() || undefined,
      ...(player.job === 'zone' && player.area && { area: player.area }),
      ...(player.job === 'zone' && player.zoneName?.trim() && { zoneName: player.zoneName.trim() }),
      ...(player.pushes && { pushes: true }),
      takes: matched(player),
      start: player.start,
      motion: timedMotion(player),
      path: timedPath(player),
      ...drawnOf(player.points, player.wait),
      option: player.option && {
        when: player.option.when,
        read: player.option.read.trim() || undefined,
        pathType: player.option.pathType,
        path: timedPath(asOption(player)),
        ...drawnOf(player.option.points, player.wait),
      },
    })),
  }
}

const drawnOf = (points: DrawnPoint[], wait = 0) => (isCurved(points) || (wait > 0 && points.length > 0) ? { drawn: points } : {})

function readsFrom(players: DraftPlayer[]): string[] | undefined {
  const reads = players
    .filter(({ read, points, pathType, carries }) => read && points.length > 0 && pathType === 'route' && !carries)
    .sort((a, b) => a.read! - b.read!)
  return reads.length > 0 ? reads.map(({ id }) => id) : undefined
}

// Makes him that read. Whoever was takes the one he had.
export function setRead(players: DraftPlayer[], id: string, read?: number): DraftPlayer[] {
  const before = players.find((player) => player.id === id)?.read
  return players.map((player) =>
    player.id === id ? { ...player, read }
    : read && player.read === read ? { ...player, read: before }
    : player,
  )
}

function timedMotion({ motion, start }: DraftPlayer): Player['motion'] {
  if (!motion) return undefined
  const { x, y, fast } = motion
  const seconds = pathLength(motionPath(motion, start)) / MOTION_SPEED[fast ? 'fast' : 'jog']
  // Dragged back to where he started, so there's nothing to do.
  return seconds > 0.05 ? { x, y, seconds: Math.round(seconds * 100) / 100 } : undefined
}

// A defender's job in the editor's terms.
export function defenderJob(player: Player, play: Play): Pick<DraftPlayer, 'job' | 'zone' | 'area' | 'zoneName'> {
  if (player.side !== 'defense') return {}
  if (play.rushers?.includes(player.id)) return { job: 'rush' }
  if (player.covers === 'man') return { job: 'man' }
  return player.covers ? { job: 'zone', zone: player.covers, ...(player.area && { area: player.area }), ...(player.zoneName && { zoneName: player.zoneName }) } : {}
}

function speedOf({ path }: Player): Speed {
  const time = (path.at(-1)?.time ?? 0) - waitOf({ path })
  if (time <= 0) return 'normal'
  const pace = pathLength(path) / time
  const speeds = Object.keys(YARDS_PER_SECOND) as Speed[]
  return speeds.sort((a, b) => Math.abs(YARDS_PER_SECOND[a] - pace) - Math.abs(YARDS_PER_SECOND[b] - pace))[0]
}

// His motion in the editor's terms.
function motionOf({ motion, start }: Player): DraftPlayer['motion'] {
  if (!motion) return undefined
  const { x, y, seconds } = motion
  const pace = pathLength(motionPath(motion, start)) / seconds
  return { x, y, fast: pace > (MOTION_SPEED.jog + MOTION_SPEED.fast) / 2 }
}

// The team a play is for. On special teams that can be the one getting the kick.
export const taughtSide = ({ category, kick }: Pick<Play, 'category' | 'kick'>): Side => (category === 'special-teams' ? (kick?.side ?? 'offense') : category)

// A drawing that starts as a copy of a play. Only the side being taught comes along, except on
// special teams, where both do.
export function playToDraft(play: Play, id: string): Draft {
  const isSpecial = play.category === 'special-teams'
  const side = taughtSide(play)
  const copied = play.players.filter((player) => isSpecial || player.side === side)
  // Everyone gets a new id, in the same order.
  const idNow = (old?: string) => {
    const at = copied.findIndex((player) => player.id === old)
    return at < 0 ? undefined : `p${at + 1}`
  }
  return {
    ...newDraft(id, undefined, play.category),
    teamSize: play.teamSize ?? DEFAULT_LEAGUE.playersPerSide,
    fieldWidth: play.fieldWidth ?? DEFAULT_LEAGUE.fieldWidth,
    name: `${play.name} copy`.slice(0, 40),
    description: (play.description ?? '').slice(0, 240),
    ...(play.goodOn && { goodOn: play.goodOn }),
    ...(play.notes && { notes: play.notes }),
    ...(play.kick && { kick: { ...play.kick, by: idNow(play.kick.by), returner: idNow(play.kick.returner) } }),
    players: addLineUp(
      [],
      copied
        .map((player) => ({
          label: player.label,
          group: player.group,
          start: player.start,
          // A zone defender's path was drawn against one offense. In a copy he follows his zone.
          points: defenderJob(player, play).job === 'zone' ? [] : (player.drawn ?? player.path.slice(1).map(({ x, y }) => ({ x, y }))),
          pathType: player.pathType ?? 'route',
          speed: speedOf(player),
          ...(waitOf(player) > 0 && player.drawn && { wait: waitOf(player) }),
          hot: player.id === play.hotReceiver,
          ...(player.pushes && { pushes: true }),
          ...(player.id === play.passTo && { target: true }),
          ...(play.reads?.includes(player.id) && { read: play.reads.indexOf(player.id) + 1 }),
          ...(player.motion && { motion: motionOf(player) }),
          // Only one side comes along, so it's who they were like that's kept.
          ...(player.takes && { takes: { ...player.takes, id: isSpecial ? idNow(player.takes.id) : undefined } }),
          ...(player.id === play.ballCarrier && { carries: true }),
          ...(play.moves?.some(({ to }) => to === player.id) && { gets: play.moves.flatMap(({ to, how }, i) => (to === player.id ? [{ order: i + 1, how }] : [])) }),
          ...(player.group === 'QB' && play.decide && { decide: play.decide }),
          ...defenderJob(player, play),
        })),
    ),
  }
}
