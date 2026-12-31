import { FIELD_WIDTH } from '../engine/coords'
import { addLineUp, defenderJob, snapToField, type LinedUp } from '../engine/draft'
import { relink, unlink } from '../engine/matchmaking'
import { ELEVEN } from '../engine/league'
import type { Draft, DraftPlayer } from '../types/draft'
import type { Group, Side } from '../types/play'
import { plays } from './plays'

export type Formation = {
  name: string
  side: Side
  teamSize: number
  // Only for this kind of football, or for every kind but it.
  only?: string
  not?: string
  // The built-in play it was read from.
  playId?: string
  // Where everyone stands on a full field. Narrow fields squeeze the outside in.
  players: LinedUp[]
}

// A spot is yards from the middle of the field, then yards past the line.
type Spot = [label: string, group: Group, x: number, y: number]
type Defender = [...Spot, job: 'rush' | 'man' | [x: number, y: number]]

const MIDDLE = FIELD_WIDTH / 2
const offense = (teamSize: number, name: string, spots: Spot[], extra: Partial<Formation> = {}): Formation => ({
  name,
  side: 'offense',
  teamSize,
  players: spots.map(([label, group, x, y]) => ({ label, group, start: { x: MIDDLE + x, y } })),
  ...extra,
})
const defense = (teamSize: number, name: string, spots: Defender[], extra: Partial<Formation> = {}): Formation => ({
  name,
  side: 'defense',
  teamSize,
  players: spots.map(([label, group, x, y, job]) => ({
    label,
    group,
    start: { x: MIDDLE + x, y },
    job: typeof job === 'string' ? job : 'zone',
    zone: typeof job === 'string' ? undefined : { x: MIDDLE + job[0], y: job[1] },
  })),
  ...extra,
})

const CENTER: Spot[] = [['C', 'OL', 0, -1]]
const THREE: Spot[] = [['G', 'OL', -2, -1], ...CENTER, ['G', 'OL', 2, -1]]
const FIVE: Spot[] = [['T', 'OL', -4, -1], ...THREE, ['T', 'OL', 4, -1]]
const GUN: Spot = ['Q', 'QB', 0, -5]
const UNDER: Spot = ['Q', 'QB', 0, -2.5]
const BACK: Spot = ['R', 'RB', -2.5, -5]
// The quarterback a little back, with a back right behind.
const PISTOL: Spot = ['Q', 'QB', 0, -4.5]
const DEEP_BACK: Spot = ['R', 'RB', 0, -7.5]
const X: Spot = ['X', 'WR', -18, -1]
const Z: Spot = ['Z', 'WR', 18, -1]
// Back off the line, because a tight end on the same side is on it. Only the ends of the line can
// catch a pass, so someone on it farther out would take the tight end out of the play.
const X_OFF: Spot = ['X', 'WR', -18, -2]
const Z_OFF: Spot = ['Z', 'WR', 18, -2]
const BUNCH: Spot[] = [['Y', 'WR', 6.5, -1], ['H', 'WR', 4, -3], ['Z', 'WR', 9, -3]]

// Read from a built-in play, so fixing that play fixes it here too.
function fromPlay(name: string, playId: string): Formation {
  const play = plays.find(({ id }) => id === playId)!
  const side: Side = play.category === 'defense' ? 'defense' : 'offense'
  return {
    name,
    side,
    teamSize: ELEVEN,
    playId,
    players: play.players
      .filter((player) => player.side === side)
      .map((player) => ({
        label: player.label,
        group: player.group,
        start: player.start,
        job: undefined,
        zone: undefined,
        ...defenderJob(player, play),
      })),
  }
}

// Lineups to start a drawing from, for each team size.
export const FORMATIONS: Formation[] = [
  // Eleven
  fromPlay('Shotgun', 'slant'),
  fromPlay('Pistol', 'pistol-smash'),
  fromPlay('Singleback', 'play-action-boot'),
  fromPlay('I-Form', 'power'),
  offense(11, 'Trips', [...FIVE, GUN, BACK, X, ['Y', 'TE', 6, -1], ['H', 'WR', 12, -2], Z_OFF]),
  offense(11, 'Empty', [...FIVE, GUN, X, ['H', 'WR', -11, -2], ['Y', 'TE', 6, -1], ['R', 'RB', 12, -2], Z_OFF]),
  offense(11, 'Bunch', [...FIVE, GUN, BACK, X, ['Y', 'TE', 10, -1], ['H', 'WR', 8, -3], ['Z', 'WR', 12.5, -3]]),
  offense(11, 'Wishbone', [...FIVE, UNDER, ['F', 'RB', 0, -5], ['R', 'RB', -3, -7], ['H', 'RB', 3, -7], ['Y', 'TE', 6, -1], X]),
  offense(11, 'Wing-T', [...FIVE, UNDER, ['F', 'RB', 0, -5.5], ['R', 'RB', -4.5, -5], ['Y', 'TE', 6, -1], ['H', 'WR', 8, -2.5], X]),
  offense(11, 'Goal Line', [...FIVE, UNDER, ['F', 'RB', 0, -5], ['R', 'RB', 0, -7.5], ['Y', 'TE', 6, -1], ['U', 'TE', -6, -1], ['Z', 'WR', 8, -2.5]]),
  offense(11, 'Pro Set', [...FIVE, UNDER, ['R', 'RB', -3.5, -6], ['F', 'RB', 3.5, -6], X, ['Y', 'TE', 6, -1], Z_OFF]),
  offense(11, 'Offset I', [...FIVE, UNDER, ['F', 'RB', 2.5, -5], ['R', 'RB', 0, -7.5], X, ['Y', 'TE', 6, -1], Z_OFF]),
  offense(11, 'Twins', [...FIVE, UNDER, ['R', 'RB', 0, -7], X_OFF, ['H', 'WR', -11, -2], ['U', 'TE', -6, -1], ['Y', 'TE', 6, -1]]),
  offense(11, 'Pistol Trips', [...FIVE, PISTOL, DEEP_BACK, X, ['Y', 'TE', 6, -1], ['H', 'WR', 12, -2], Z_OFF]),
  offense(11, 'Pistol Wing', [...FIVE, PISTOL, DEEP_BACK, X, ['Y', 'TE', 6, -1], ['H', 'WR', 7.6, -2.5], Z_OFF]),
  offense(11, 'Pistol Full House', [...FIVE, PISTOL, DEEP_BACK, ['F', 'RB', -2.8, -5], ['H', 'RB', 2.8, -5], X, ['Y', 'TE', 6, -1]]),
  offense(11, 'Ace Wing', [...FIVE, UNDER, ['R', 'RB', 0, -7], X, ['Y', 'TE', 6, -1], ['H', 'WR', 7.6, -2.5], Z_OFF]),
  offense(11, 'Gun Wing', [...FIVE, GUN, BACK, X, ['Y', 'TE', 6, -1], ['H', 'WR', 7.6, -2.5], Z_OFF]),
  offense(11, 'Double Wing', [...FIVE, UNDER, ['F', 'RB', 0, -5.5], ['U', 'TE', -6, -1], ['Y', 'TE', 6, -1], ['H', 'WR', -7.6, -2.5], ['Z', 'WR', 7.6, -2.5]]),
  offense(11, 'Flexbone', [...FIVE, UNDER, ['F', 'RB', 0, -6], X, ['H', 'WR', -5.6, -2.5], ['W', 'WR', 5.6, -2.5], Z]),
  offense(11, 'Tush Push', [...FIVE, UNDER, ['F', 'RB', -1.4, -4.4], ['R', 'RB', 1.4, -4.4], ['U', 'TE', -6, -1], ['Y', 'TE', 6, -1], ['Z', 'WR', 7.6, -2.5]]),
  fromPlay('4-3 Cover 2', 'cover-2'),
  fromPlay('4-3 Cover 3', 'cover-3'),
  fromPlay('4-3 Cover 4', 'cover-4'),
  fromPlay('4-3 2-Man', '2-man'),
  defense(11, '3-4 Cover 3', [
    ['E', 'DL', -4, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 4, 1, 'rush'], ['W', 'LB', -7, 1.5, 'rush'],
    ['M', 'LB', -2.5, 4.5, [-5, 7]], ['M', 'LB', 2.5, 4.5, [5, 7]], ['S', 'LB', 8, 3, [17, 5]],
    ['C', 'DB', -18, 7, [-18, 14]], ['C', 'DB', 18, 7, [18, 14]], ['FS', 'DB', 0, 13, [0, 15]], ['SS', 'DB', -9, 7, [-17, 5]],
  ]),
  defense(11, 'Nickel Cover 2', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['W', 'LB', -4, 4.5, [-10, 7]], ['M', 'LB', 2, 4.5, [0, 8]], ['N', 'DB', 11, 5, [10, 7]],
    ['C', 'DB', -18, 6, [-20, 5]], ['C', 'DB', 18, 6, [20, 5]], ['FS', 'DB', -10, 13, [-13, 15]], ['SS', 'DB', 10, 13, [13, 15]],
  ]),
  defense(11, 'Nickel Blitz', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['W', 'LB', -3.5, 3.5, 'rush'], ['M', 'LB', 3, 4.5, 'man'], ['N', 'DB', 11, 5, 'man'], ['SS', 'DB', -9, 7, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 0, 13, [0, 15]],
  ]),
  defense(11, '3-4 Man', [
    ['E', 'DL', -4, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 4, 1, 'rush'], ['W', 'LB', -7, 1.5, 'rush'],
    ['M', 'LB', -2.5, 4.5, 'man'], ['M', 'LB', 2.5, 4.5, 'man'], ['S', 'LB', 8, 3, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 0, 13, [0, 15]], ['SS', 'DB', 9, 8, 'man'],
  ]),
  defense(11, '3-4 Edge Blitz', [
    ['E', 'DL', -4, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 4, 1, 'rush'], ['W', 'LB', -7, 1.5, 'rush'], ['S', 'LB', 7, 1.5, 'rush'],
    ['M', 'LB', -2.5, 4.5, [-8, 6]], ['M', 'LB', 2.5, 4.5, [8, 6]],
    ['C', 'DB', -18, 7, [-18, 14]], ['C', 'DB', 18, 7, [18, 14]], ['FS', 'DB', 0, 13, [0, 15]], ['SS', 'DB', 6, 8, [0, 7]],
  ]),
  defense(11, '3-3-5 Cover 3', [
    ['E', 'DL', -4, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 4, 1, 'rush'],
    ['W', 'LB', -5, 4.5, [-9, 7]], ['M', 'LB', 0, 4.5, [0, 7]], ['S', 'LB', 5, 4.5, [9, 7]], ['N', 'DB', 11, 5, [19, 5]], ['SS', 'DB', -11, 5, [-19, 5]],
    ['C', 'DB', -18, 7, [-18, 14]], ['FS', 'DB', 0, 13, [0, 15]], ['C', 'DB', 18, 7, [18, 14]],
  ]),
  defense(11, '4-4 Cover 3', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['W', 'LB', -8, 3.5, [-15, 5]], ['M', 'LB', -2.5, 4.5, [-5, 7]], ['M', 'LB', 2.5, 4.5, [5, 7]], ['S', 'LB', 8, 3.5, [15, 5]],
    ['C', 'DB', -18, 7, [-18, 14]], ['FS', 'DB', 0, 12, [0, 15]], ['C', 'DB', 18, 7, [18, 14]],
  ]),
  defense(11, '5-2 Cover 3', [
    ['E', 'DL', -6.5, 1, 'rush'], ['T', 'DL', -3, 1, 'rush'], ['N', 'DL', 0, 1, 'rush'], ['T', 'DL', 3, 1, 'rush'], ['E', 'DL', 6.5, 1, 'rush'],
    ['W', 'LB', -3, 4.5, [-8, 6]], ['M', 'LB', 3, 4.5, [8, 6]], ['SS', 'DB', 8, 6, [0, 7]],
    ['C', 'DB', -18, 7, [-18, 14]], ['FS', 'DB', 0, 13, [0, 15]], ['C', 'DB', 18, 7, [18, 14]],
  ]),
  defense(11, '46 Bear', [
    ['E', 'DL', -6, 1, 'rush'], ['T', 'DL', -2, 1, 'rush'], ['N', 'DL', 0, 1, 'rush'], ['T', 'DL', 2, 1, 'rush'], ['E', 'DL', 7.5, 1, 'rush'],
    ['M', 'LB', -1.5, 4.5, 'man'], ['S', 'LB', 5, 3.5, 'man'], ['SS', 'DB', -5, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 0, 13, [0, 15]],
  ]),
  defense(11, '6-2 Goal Line', [
    ['E', 'DL', -7, 1, 'rush'], ['T', 'DL', -4, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['T', 'DL', 4, 1, 'rush'], ['E', 'DL', 7, 1, 'rush'],
    ['W', 'LB', -2.5, 4, 'man'], ['M', 'LB', 2.5, 4, 'man'], ['SS', 'DB', 7, 5, 'man'], ['C', 'DB', -18, 5, 'man'], ['C', 'DB', 18, 5, 'man'],
  ]),
  defense(11, 'Tampa 2', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['W', 'LB', -6, 4.5, [-9, 7]], ['M', 'LB', 0, 5, [0, 13]], ['S', 'LB', 6, 4.5, [9, 7]],
    ['C', 'DB', -18, 6, [-20, 5]], ['C', 'DB', 18, 6, [20, 5]], ['FS', 'DB', -10, 13, [-14, 16]], ['SS', 'DB', 10, 13, [14, 16]],
  ]),
  defense(11, 'Nickel Zone Blitz', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, [9, 5]],
    ['W', 'LB', -3.5, 3.5, 'rush'], ['M', 'LB', 2, 4.5, [0, 7]], ['N', 'DB', 9, 4, 'rush'], ['SS', 'DB', -9, 7, [-10, 6]],
    ['C', 'DB', -18, 7, [-18, 14]], ['FS', 'DB', 0, 13, [0, 15]], ['C', 'DB', 18, 7, [18, 14]],
  ]),
  defense(11, 'Dime Cover 4', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['M', 'LB', 0, 5, [0, 7]], ['N', 'DB', 10, 5, [12, 6]], ['D', 'DB', -10, 5, [-12, 6]],
    ['C', 'DB', -18, 8, [-19, 15]], ['FS', 'DB', -7, 12, [-7, 15]], ['SS', 'DB', 7, 12, [7, 15]], ['C', 'DB', 18, 8, [19, 15]],
  ]),
  defense(11, 'Dime Man', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['M', 'LB', 0, 5, 'man'], ['N', 'DB', 10, 5, 'man'], ['D', 'DB', -10, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', -9, 13, [-12, 15]], ['SS', 'DB', 9, 13, [12, 15]],
  ]),
  // Nine
  offense(9, 'Spread', [...THREE, GUN, BACK, X, ['H', 'WR', -10, -2], ['Y', 'WR', 10, -2], Z]),
  offense(9, 'Trips', [...THREE, GUN, BACK, X, ['H', 'WR', 7, -2], ['Y', 'WR', 12, -2], Z]),
  offense(9, 'I-Form', [...THREE, UNDER, ['U', 'TE', -4, -1], ['Y', 'TE', 4, -1], ['F', 'RB', 0, -5], ['R', 'RB', 0, -7.5], X_OFF]),
  offense(9, 'Empty', [...THREE, GUN, X, ['H', 'WR', -9, -2], ['Y', 'WR', 6, -2], ['F', 'WR', 11, -2], Z]),
  offense(9, 'Bunch', [...THREE, GUN, BACK, X, ...BUNCH]),
  offense(9, 'Pistol', [...THREE, PISTOL, DEEP_BACK, X, ['Y', 'TE', 4, -1], ['H', 'WR', 10, -2], Z_OFF]),
  offense(9, 'Wing', [...THREE, UNDER, ['R', 'RB', 0, -7], X, ['Y', 'TE', 4, -1], ['H', 'WR', 5.6, -2.5], Z_OFF]),
  defense(9, '3-3 Cover 3', [
    ['E', 'DL', -3.5, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'],
    ['W', 'LB', -6, 4.5, [-13, 6]], ['M', 'LB', 0, 4.5, [0, 7]], ['S', 'LB', 6, 4.5, [13, 6]],
    ['C', 'DB', -18, 7, [-17, 14]], ['FS', 'DB', 0, 13, [0, 15]], ['C', 'DB', 18, 7, [17, 14]],
  ]),
  defense(9, '3-3 Man', [
    ['E', 'DL', -3.5, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'],
    ['W', 'LB', -7, 5, 'man'], ['M', 'LB', -1, 4.5, 'man'], ['S', 'LB', 7, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['FS', 'DB', 0, 13, [0, 15]], ['C', 'DB', 18, 6, 'man'],
  ]),
  defense(9, '4-2 Blitz', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['W', 'LB', -3, 4, 'rush'], ['M', 'LB', 2, 4.5, 'man'], ['C', 'DB', -18, 6, 'man'], ['FS', 'DB', 7, 7, 'man'], ['C', 'DB', 18, 6, 'man'],
  ]),
  defense(9, '4-3 Cover 2', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['W', 'LB', -8, 5, [-14, 6]], ['M', 'LB', 0, 4.5, [0, 7]], ['S', 'LB', 8, 5, [14, 6]], ['FS', 'DB', -10, 12, [-12, 15]], ['SS', 'DB', 10, 12, [12, 15]],
  ]),
  defense(9, '3-2 Cover 4', [
    ['E', 'DL', -3.5, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'], ['W', 'LB', -4, 4.5, [-8, 6]], ['M', 'LB', 4, 4.5, [8, 6]],
    ['C', 'DB', -18, 8, [-19, 14]], ['FS', 'DB', -7, 12, [-7, 15]], ['SS', 'DB', 7, 12, [7, 15]], ['C', 'DB', 18, 8, [19, 14]],
  ]),
  defense(9, '5-2 Goal Line', [
    ['E', 'DL', -5.5, 1, 'rush'], ['T', 'DL', -2.5, 1, 'rush'], ['N', 'DL', 0, 1, 'rush'], ['T', 'DL', 2.5, 1, 'rush'], ['E', 'DL', 5.5, 1, 'rush'],
    ['W', 'LB', -2.5, 4, 'man'], ['M', 'LB', 2.5, 4, 'man'], ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'],
  ]),
  // Eight, and arena
  offense(8, 'Spread', [...THREE, GUN, BACK, X, ['H', 'WR', 9, -2], Z]),
  offense(8, 'Trips', [...THREE, GUN, BACK, ['H', 'WR', 5.5, -2], ['Y', 'WR', 9, -2], Z]),
  offense(8, 'I-Form', [...THREE, UNDER, ['U', 'TE', -4, -1], ['Y', 'TE', 4, -1], ['F', 'RB', 0, -5], ['R', 'RB', 0, -7.5]]),
  offense(8, 'Empty', [...THREE, GUN, X, ['H', 'WR', -9, -2], ['Y', 'WR', 9, -2], Z]),
  offense(8, 'Bunch', [...THREE, GUN, BACK, ...BUNCH]),
  offense(8, 'Pistol', [...THREE, PISTOL, DEEP_BACK, X, ['Y', 'TE', 4, -1], Z_OFF]),
  offense(8, 'Wing', [...THREE, UNDER, ['R', 'RB', 0, -7], X, ['Y', 'TE', 4, -1], ['H', 'WR', 5.6, -2.5]]),
  defense(8, '3-2 Cover 3', [
    ['E', 'DL', -3.5, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'],
    ['W', 'LB', -4, 4.5, [-9, 6]], ['M', 'LB', 4, 4.5, [9, 6]],
    ['C', 'DB', -15, 7, [-16, 14]], ['FS', 'DB', 0, 12, [0, 15]], ['C', 'DB', 15, 7, [16, 14]],
  ]),
  defense(8, '3-2 Man', [
    ['E', 'DL', -3.5, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'],
    ['W', 'LB', -4, 4.5, 'man'], ['M', 'LB', 5, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['FS', 'DB', 0, 12, [0, 14]], ['C', 'DB', 18, 6, 'man'],
  ]),
  defense(8, '3-2 Blitz', [
    ['E', 'DL', -3.5, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'],
    ['W', 'LB', -2, 3.5, 'rush'], ['M', 'LB', 1.5, 3.5, 'rush'],
    ['C', 'DB', -18, 6, 'man'], ['FS', 'DB', 7, 7, 'man'], ['C', 'DB', 18, 6, 'man'],
  ]),
  defense(8, '4-2 Cover 2', [
    ['E', 'DL', -5, 1, 'rush'], ['T', 'DL', -1.5, 1, 'rush'], ['T', 'DL', 1.5, 1, 'rush'], ['E', 'DL', 5, 1, 'rush'],
    ['W', 'LB', -5, 4.5, [-9, 6]], ['M', 'LB', 5, 4.5, [9, 6]], ['FS', 'DB', -9, 12, [-10, 14]], ['SS', 'DB', 9, 12, [10, 14]],
  ], { not: 'arena' }),
  defense(8, '3-3 Cover 2', [
    ['E', 'DL', -3.5, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'],
    ['W', 'LB', -9, 5, [-14, 5]], ['M', 'LB', 0, 4.5, [0, 7]], ['S', 'LB', 9, 5, [14, 5]], ['FS', 'DB', -9, 12, [-10, 14]], ['SS', 'DB', 9, 12, [10, 14]],
  ], { not: 'arena' }),
  defense(8, '5-1 Goal Line', [
    ['E', 'DL', -5.5, 1, 'rush'], ['T', 'DL', -2.5, 1, 'rush'], ['N', 'DL', 0, 1, 'rush'], ['T', 'DL', 2.5, 1, 'rush'], ['E', 'DL', 5.5, 1, 'rush'],
    ['M', 'LB', 0, 4, 'man'], ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'],
  ], { not: 'arena' }),
  defense(8, 'Jack Blitz', [
    ['E', 'DL', -3.5, 1, 'rush'], ['N', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'], ['J', 'LB', 6, 3, 'rush'],
    ['M', 'LB', -2, 4.5, 'man'], ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 5, 8, 'man'],
  ], { only: 'arena' }),
  defense(8, '3-1 Cover 4', [
    ['E', 'DL', -3.5, 1, 'rush'], ['N', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'], ['M', 'LB', 0, 4.5, [0, 6]],
    ['C', 'DB', -17, 8, [-18, 13]], ['J', 'DB', -5, 10, [-5, 13]], ['FS', 'DB', 5, 10, [5, 13]], ['C', 'DB', 17, 8, [18, 13]],
  ], { only: 'arena' }),
  defense(8, 'Press 2-Man', [
    ['E', 'DL', -3.5, 1, 'rush'], ['N', 'DL', 0, 1, 'rush'], ['E', 'DL', 3.5, 1, 'rush'],
    ['M', 'LB', 4, 4.5, 'man'], ['C', 'DB', -18, 2, 'man'], ['C', 'DB', 18, 2, 'man'], ['J', 'DB', -7, 11, [-7, 14]], ['FS', 'DB', 7, 11, [7, 14]],
  ], { only: 'arena' }),
  // Seven
  offense(7, 'Spread', [...CENTER, GUN, BACK, X, ['H', 'WR', -9, -2], ['Y', 'WR', 9, -2], Z]),
  offense(7, 'Trips', [...CENTER, GUN, BACK, X, ['H', 'WR', 6, -2], ['Y', 'WR', 11, -1], Z]),
  offense(7, 'Bunch', [...CENTER, GUN, BACK, X, ...BUNCH]),
  offense(7, 'Empty', [...CENTER, GUN, X, ['H', 'WR', -9, -2], ['Y', 'WR', 6, -2], ['F', 'WR', 11, -1], Z]),
  offense(7, 'Pistol', [...CENTER, PISTOL, DEEP_BACK, X, ['H', 'WR', -9, -2], ['Y', 'WR', 9, -2], Z]),
  offense(7, 'Stack', [...CENTER, GUN, BACK, ['X', 'WR', -13, -1], ['H', 'WR', -13, -3.5], ['Z', 'WR', 13, -1], ['Y', 'WR', 13, -3.5]]),
  defense(7, 'Cover 2', [
    ['R', 'DL', 0, 7, 'rush'], ['W', 'LB', -5, 5, [-5, 7]], ['M', 'LB', 5, 5, [5, 7]],
    ['C', 'DB', -16, 5, [-17, 5]], ['C', 'DB', 16, 5, [17, 5]], ['FS', 'DB', -8, 12, [-11, 15]], ['SS', 'DB', 8, 12, [11, 15]],
  ], { not: 'passing' }),
  defense(7, 'Cover 3', [
    ['R', 'DL', 0, 7, 'rush'], ['W', 'LB', -8, 5, [-11, 6]], ['M', 'LB', 0, 5, [0, 7]], ['S', 'LB', 8, 5, [11, 6]],
    ['C', 'DB', -17, 7, [-17, 14]], ['FS', 'DB', 0, 12, [0, 15]], ['C', 'DB', 17, 7, [17, 14]],
  ], { not: 'passing' }),
  defense(7, 'Man, Rush 1', [
    ['R', 'DL', 3, 7, 'rush'], ['W', 'LB', -9, 5, 'man'], ['M', 'LB', -2, 5, 'man'], ['N', 'DB', 9, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['FS', 'DB', 0, 13, [0, 15]], ['C', 'DB', 18, 6, 'man'],
  ], { not: 'passing' }),
  defense(7, 'Drop 7, Cover 2', [
    ['W', 'LB', -8, 5, [-9, 7]], ['M', 'LB', 0, 5, [0, 7]], ['S', 'LB', 8, 5, [9, 7]],
    ['C', 'DB', -18, 5, [-20, 5]], ['C', 'DB', 18, 5, [20, 5]], ['FS', 'DB', -10, 12, [-13, 15]], ['SS', 'DB', 10, 12, [13, 15]],
  ], { only: 'passing' }),
  defense(7, 'Drop 7, Cover 3', [
    ['W', 'LB', -10, 5, [-18, 5]], ['M', 'LB', -3, 5, [-6, 7]], ['S', 'LB', 3, 5, [6, 7]], ['N', 'DB', 10, 5, [18, 5]],
    ['C', 'DB', -18, 7, [-18, 14]], ['FS', 'DB', 0, 13, [0, 15]], ['C', 'DB', 18, 7, [18, 14]],
  ], { only: 'passing' }),
  defense(7, 'Man, Robber', [
    ['W', 'LB', -9, 5, 'man'], ['M', 'LB', -2, 5, 'man'], ['N', 'DB', 9, 5, 'man'], ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'],
    ['SS', 'DB', 3, 7, [0, 7]], ['FS', 'DB', 0, 13, [0, 15]],
  ], { only: 'passing' }),
  defense(7, 'Cover 4, Rush 1', [
    ['R', 'DL', 0, 7, 'rush'], ['W', 'LB', -7, 5, [-9, 6]], ['M', 'LB', 7, 5, [9, 6]],
    ['C', 'DB', -18, 8, [-19, 14]], ['FS', 'DB', -6, 12, [-7, 15]], ['SS', 'DB', 6, 12, [7, 15]], ['C', 'DB', 18, 8, [19, 14]],
  ], { not: 'passing' }),
  defense(7, 'Five Under, Rush 1', [
    ['R', 'DL', 3, 7, 'rush'], ['C', 'DB', -18, 5, [-18, 5]], ['W', 'LB', -9, 5, [-9, 6]], ['M', 'LB', 0, 5, [0, 6]], ['S', 'LB', 9, 5, [9, 6]], ['C', 'DB', 18, 5, [18, 5]],
    ['FS', 'DB', 0, 13, [0, 15]],
  ], { not: 'passing' }),
  defense(7, 'Man Blitz, Rush 2', [
    ['R', 'DL', -3, 7, 'rush'], ['B', 'LB', 3, 7, 'rush'], ['W', 'LB', -9, 5, 'man'], ['M', 'LB', 0, 5, 'man'], ['N', 'DB', 9, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'],
  ], { not: 'passing' }),
  defense(7, 'Drop 7, Cover 4', [
    ['W', 'LB', -10, 5, [-13, 6]], ['M', 'LB', 0, 5, [0, 7]], ['S', 'LB', 10, 5, [13, 6]],
    ['C', 'DB', -18, 8, [-20, 15]], ['FS', 'DB', -6, 12, [-7, 15]], ['SS', 'DB', 6, 12, [7, 15]], ['C', 'DB', 18, 8, [20, 15]],
  ], { only: 'passing' }),
  defense(7, 'Man, One Deep', [
    ['W', 'LB', -9, 5, 'man'], ['M', 'LB', -3, 5, 'man'], ['S', 'LB', 3, 5, 'man'], ['N', 'DB', 9, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 0, 13, [0, 15]],
  ], { only: 'passing' }),
  defense(7, 'Man, Two Deep', [
    ['W', 'LB', -9, 5, 'man'], ['M', 'LB', 0, 5, 'man'], ['N', 'DB', 9, 5, 'man'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', -10, 13, [-12, 15]], ['SS', 'DB', 10, 13, [12, 15]],
  ], { only: 'passing' }),
  // Six
  offense(6, 'Spread', [...CENTER, GUN, BACK, X, ['H', 'WR', 8, -2], Z]),
  offense(6, 'Tight', [...CENTER, GUN, ['U', 'TE', -2.5, -1], ['Y', 'TE', 2.5, -1], ['R', 'RB', -3, -5], ['H', 'RB', 3, -5]]),
  offense(6, 'Empty', [...CENTER, GUN, X, ['H', 'WR', -8, -2], ['Y', 'WR', 8, -2], Z]),
  offense(6, 'Trips', [...CENTER, GUN, X, ['H', 'WR', 5, -2], ['Y', 'WR', 10, -1], Z]),
  offense(6, 'Pistol', [...CENTER, PISTOL, DEEP_BACK, X, ['H', 'WR', 8, -2], Z]),
  offense(6, 'Bunch', [...CENTER, GUN, X, ...BUNCH]),
  defense(6, '3-2 Zone', [
    ['E', 'DL', -4, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 4, 1, 'rush'],
    ['W', 'LB', -8, 5, [-11, 6]], ['M', 'LB', 8, 5, [11, 6]], ['FS', 'DB', 0, 12, [0, 14]],
  ]),
  defense(6, '2-3 Man', [
    ['E', 'DL', -2.5, 1, 'rush'], ['E', 'DL', 2.5, 1, 'rush'],
    ['M', 'LB', 5, 5, 'man'], ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 0, 12, [0, 14]],
  ]),
  defense(6, '2-3-1 Zone', [
    ['E', 'DL', -2.5, 1, 'rush'], ['E', 'DL', 2.5, 1, 'rush'],
    ['C', 'DB', -15, 5, [-16, 5]], ['M', 'LB', 0, 5, [0, 6]], ['C', 'DB', 15, 5, [16, 5]], ['FS', 'DB', 0, 12, [0, 14]],
  ]),
  defense(6, '2-2-2 Zone', [
    ['E', 'DL', -2.5, 1, 'rush'], ['E', 'DL', 2.5, 1, 'rush'], ['W', 'LB', -8, 5, [-9, 6]], ['M', 'LB', 8, 5, [9, 6]],
    ['C', 'DB', -10, 11, [-10, 14]], ['C', 'DB', 10, 11, [10, 14]],
  ]),
  defense(6, '3-3 Man', [
    ['E', 'DL', -4, 1, 'rush'], ['T', 'DL', 0, 1, 'rush'], ['E', 'DL', 4, 1, 'rush'],
    ['M', 'LB', 4, 5, 'man'], ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'],
  ]),
  defense(6, '2-4 Blitz', [
    ['E', 'DL', -3, 1, 'rush'], ['E', 'DL', 3, 1, 'rush'], ['W', 'LB', -1.5, 4, 'rush'], ['M', 'LB', 1.5, 4, 'rush'],
    ['C', 'DB', -18, 6, 'man'], ['C', 'DB', 18, 6, 'man'],
  ]),
  // Five
  offense(5, 'Spread', [...CENTER, GUN, X, ['H', 'WR', 7, -2], Z]),
  offense(5, 'Trips', [...CENTER, GUN, ['H', 'WR', 5, -2], ['Y', 'WR', 9, -1], Z]),
  offense(5, 'Bunch', [...CENTER, GUN, ...BUNCH]),
  offense(5, 'Stack', [...CENTER, GUN, ['X', 'WR', -12, -1], ['H', 'WR', -12, -3.5], ['Z', 'WR', 12, -1]]),
  offense(5, 'Split Back', [...CENTER, GUN, ['R', 'RB', -3, -5], X, Z]),
  defense(5, '2-2 Zone, Rush 1', [
    ['R', 'DL', 0, 7, 'rush'], ['W', 'LB', -7, 5, [-9, 5]], ['M', 'LB', 7, 5, [9, 5]],
    ['C', 'DB', -7, 12, [-9, 13]], ['C', 'DB', 7, 12, [9, 13]],
  ]),
  defense(5, '3-1 Zone, Rush 1', [
    ['R', 'DL', 3, 7, 'rush'], ['C', 'DB', -14, 5, [-15, 5]], ['M', 'LB', 0, 5, [0, 6]], ['C', 'DB', 14, 5, [15, 5]], ['FS', 'DB', 0, 12, [0, 14]],
  ]),
  defense(5, 'Man, Rush 1', [
    ['R', 'DL', 3, 7, 'rush'], ['C', 'DB', -18, 6, 'man'], ['M', 'LB', 7, 5, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 0, 12, [0, 14]],
  ]),
  defense(5, '3-2 Zone, No Rush', [
    ['C', 'DB', -14, 5, [-15, 5]], ['M', 'LB', 0, 5, [0, 6]], ['C', 'DB', 14, 5, [15, 5]],
    ['FS', 'DB', -7, 12, [-9, 13]], ['SS', 'DB', 7, 12, [9, 13]],
  ]),
  defense(5, 'Man Blitz, Rush 2', [
    ['R', 'DL', -3, 7, 'rush'], ['B', 'LB', 3, 7, 'rush'], ['C', 'DB', -18, 6, 'man'], ['M', 'LB', 5, 5, 'man'], ['C', 'DB', 18, 6, 'man'],
  ]),
  defense(5, 'Man, No Rush', [
    ['C', 'DB', -18, 6, 'man'], ['W', 'LB', -4, 5, 'man'], ['M', 'LB', 4, 5, 'man'], ['C', 'DB', 18, 6, 'man'], ['FS', 'DB', 0, 12, [0, 14]],
  ]),
]

type Kind = Pick<Draft, 'teamSize' | 'format'>

export const formationsFor = (side: Side, { teamSize, format }: Kind): Formation[] =>
  FORMATIONS.filter(
    (formation) =>
      formation.side === side &&
      formation.teamSize === teamSize &&
      (!formation.only || formation.only === format) &&
      (!formation.not || formation.not !== format),
  )

// How far from the middle players keep their spacing on a narrow field, in yards.
const BOX = 9

// Puts one side in a formation, in place of whoever was there. Defenders bring their
// jobs along. Nobody has a path yet.
export function lineUpIn(players: DraftPlayer[], formation: Formation, fieldWidth = FIELD_WIDTH): DraftPlayer[] {
  const place = (at: { x: number; y: number }) => {
    if (fieldWidth === FIELD_WIDTH) return { x: at.x, y: at.y }
    const from = at.x - MIDDLE
    const share = (fieldWidth / 2 - BOX) / (MIDDLE - BOX)
    const spread = Math.sign(from) * (BOX + (Math.abs(from) - BOX) * share)
    const x = fieldWidth / 2 + (Math.abs(from) > BOX ? spread : from)
    return snapToField({ x, y: at.y }, undefined, fieldWidth)
  }
  const next = addLineUp(
    unlink(players.filter(({ side }) => side !== formation.side)),
    formation.players.map((player) => ({
      ...player,
      start: place(player.start),
      zone: player.zone && place(player.zone),
    })),
  )
  return relink(next, fieldWidth)
}
