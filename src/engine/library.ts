import type { DraftPlayer } from '../types/draft'
import type { MyFormation, MyRoute } from '../types/library'
import type { DrawnPoint, Position, Side } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { addLineUp, mapPoints, snapToField } from './draft'
import { relink, unlink } from './matchmaking'

// Turns what's on the field into something to keep, and back again.

type Field = { teamSize: number; fieldWidth: number }

export function toFormation(players: DraftPlayer[], side: Side, { teamSize, fieldWidth }: Field, id: string, name: string): MyFormation {
  return {
    id, name, side, teamSize, fieldWidth,
    players: players
      .filter((player) => player.side === side)
      .map(({ label, group, start, job, zone, area, zoneName }) => ({ label: label.trim() || '?', group, start, job, ...(job === 'zone' && { zone, area, zoneName }) })),
  }
}

export const formationFits = (formation: MyFormation, side: Side, { teamSize, fieldWidth }: Field): boolean =>
  formation.side === side && formation.teamSize === teamSize && formation.fieldWidth === fieldWidth

export function lineUpMine(players: DraftPlayer[], { side, players: spots }: MyFormation, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  return relink(addLineUp(unlink(players.filter((player) => player.side !== side)), spots), fieldWidth)
}

// Routes are kept as if run from the left side.
export function toRoute({ start, points }: Pick<DraftPlayer, 'start' | 'points'>, fieldWidth: number, id: string, name: string): MyRoute {
  const isRight = start.x > fieldWidth / 2
  const turn = ({ x, y }: Position): Position => ({ x: isRight ? Math.round((fieldWidth - x) * 100) / 100 : x, y })
  return { id, name, start: turn(start), points: mapPoints(points, turn) }
}

// Anyone this close to the line runs to a depth counted from it, like the built-in routes.
const NEAR = -3.5

export function routeFor(route: MyRoute, start: Position, fieldWidth: number): DrawnPoint[] {
  const inside = start.x > fieldWidth / 2 ? -1 : 1
  const back = start.y >= NEAR && route.start.y >= NEAR ? 0 : start.y - route.start.y
  return mapPoints(route.points, ({ x, y }) => snapToField({ x: start.x + (x - route.start.x) * inside, y: y + back }, undefined, fieldWidth))
}
