import type { League } from '../types/league'
import { FIELD_WIDTH } from './coords'

export const ELEVEN = 11
// With this few players, the center can catch a pass too.
export const SMALL_TEAM = 7

export const DEFAULT_LEAGUE: League = {
  playersPerSide: ELEVEN,
  firstDown: 10,
  fieldWidth: FIELD_WIDTH,
}

// Common rules to start from. Leagues differ, so every number can be changed.
export const PRESETS: { name: string; league: League }[] = [
  { name: '11-player', league: DEFAULT_LEAGUE },
  { name: '8-player', league: { playersPerSide: 8, firstDown: 10, fieldWidth: 40 } },
  { name: '6-player', league: { playersPerSide: 6, firstDown: 15, fieldWidth: 40 } },
  { name: '7-on-7 flag', league: { playersPerSide: 7, firstDown: 20, fieldWidth: 40 } },
  { name: '5-on-5 flag', league: { playersPerSide: 5, firstDown: 20, fieldWidth: 30 } },
]

export const WIDTHS: { name: string; width: number }[] = [
  { name: '25 yd', width: 25 },
  { name: '30 yd', width: 30 },
  { name: '40 yd', width: 40 },
  { name: 'Full', width: FIELD_WIDTH },
]

export function isSameLeague(a: League, b: League): boolean {
  return (
    a.playersPerSide === b.playersPerSide &&
    a.firstDown === b.firstDown &&
    a.fieldWidth === b.fieldWidth
  )
}
