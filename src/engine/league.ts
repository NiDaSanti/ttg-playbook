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

// A kind of football, with common rules to start from. Leagues differ, so every number
// can be changed.
export type Format = {
  id: string
  name: string
  about: string
  league: League
  // Yards from each sideline to the hash marks, on a full field.
  hashes?: number
  // Goal line to goal line, and how far from its own goal a team starts after a score, in yards.
  // Left out, it's 100 and 25.
  field?: { length: number; start: number }
}

const rules = (format: string, playersPerSide: number, firstDown: number, fieldWidth: number): League => ({
  playersPerSide,
  firstDown,
  fieldWidth,
  format,
})

export const SCHOOL_HASHES = 17.8

// Where two share a team size and field, the first is used when nobody has said which.
export const FORMATS: Format[] = [
  { id: 'flag-5', name: '5-on-5 flag', about: 'Fast, no line', league: rules('flag-5', 5, 20, 30), field: { length: 50, start: 5 } },
  { id: 'flag-7', name: '7-on-7 flag', about: 'One rusher', league: rules('flag-7', 7, 20, 40) },
  { id: 'passing', name: '7-on-7 passing', about: 'No rush, all routes', league: rules('passing', 7, 15, FIELD_WIDTH), field: { length: 100, start: 60 } },
  { id: 'six', name: '6-player', about: 'Wide open', league: rules('six', 6, 15, 40), field: { length: 80, start: 20 } },
  { id: 'eight', name: '8-player', about: 'Three linemen', league: rules('eight', 8, 10, 40), field: { length: 80, start: 20 } },
  { id: 'nine', name: '9-player', about: 'Small school', league: rules('nine', 9, 10, FIELD_WIDTH) },
  { id: 'arena', name: 'Arena', about: 'Indoors, tight walls', league: rules('arena', 8, 10, 28), field: { length: 50, start: 5 } },
  { id: 'school', name: 'High school', about: '11 a side, wide hashes', league: rules('school', 11, 10, FIELD_WIDTH), hashes: SCHOOL_HASHES },
  { id: 'college', name: 'College', about: '11 a side', league: rules('college', 11, 10, FIELD_WIDTH), hashes: 20 },
  { id: 'pro', name: 'Pro', about: '11 a side, tight hashes', league: rules('pro', 11, 10, FIELD_WIDTH), hashes: 23.6 },
]

// The kind of football these rules are for. A changed team size or field can make it none of them.
export function formatOf({ playersPerSide, fieldWidth, format }: Omit<League, 'firstDown'>): Format | undefined {
  const fits = FORMATS.filter(({ league }) => league.playersPerSide === playersPerSide && league.fieldWidth === fieldWidth)
  return fits.find(({ id }) => id === format) ?? fits[0]
}

export const WIDTHS: { name: string; width: number }[] = [
  { name: '25 yd', width: 25 },
  { name: '30 yd', width: 30 },
  { name: '40 yd', width: 40 },
  { name: 'Full', width: FIELD_WIDTH },
]
