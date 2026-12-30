import type { DraftPlayer } from '../types/draft'
import type { Position } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { snapToField } from './draft'

// The zones coaches have names for, so a defender can be sent to one with a tap.

export type Landmark = {
  id: string
  // For the button, and for the bubble on the field.
  title: string
  name: string
  row: 'Underneath' | 'Deep'
  // Share of the field from left to right, and yards past the line.
  across: number
  y: number
}

export const LANDMARKS: Landmark[] = [
  { id: 'flat-l', title: 'Left flat', name: 'Flat', row: 'Underneath', across: 0.1, y: 5 },
  { id: 'curl-l', title: 'Left curl', name: 'Curl', row: 'Underneath', across: 0.25, y: 8.5 },
  { id: 'hook-l', title: 'Left hook', name: 'Hook', row: 'Underneath', across: 0.39, y: 6.5 },
  { id: 'hole', title: 'Middle hole', name: 'Hole', row: 'Underneath', across: 0.5, y: 8.5 },
  { id: 'hook-r', title: 'Right hook', name: 'Hook', row: 'Underneath', across: 0.61, y: 6.5 },
  { id: 'curl-r', title: 'Right curl', name: 'Curl', row: 'Underneath', across: 0.75, y: 8.5 },
  { id: 'flat-r', title: 'Right flat', name: 'Flat', row: 'Underneath', across: 0.9, y: 5 },
  { id: 'half-l', title: 'Left half', name: 'Deep half', row: 'Deep', across: 0.25, y: 15 },
  { id: 'half-r', title: 'Right half', name: 'Deep half', row: 'Deep', across: 0.75, y: 15 },
  { id: 'third-l', title: 'Left third', name: 'Deep third', row: 'Deep', across: 1 / 6, y: 15 },
  { id: 'middle', title: 'Deep middle', name: 'Deep middle', row: 'Deep', across: 0.5, y: 15 },
  { id: 'third-r', title: 'Right third', name: 'Deep third', row: 'Deep', across: 5 / 6, y: 15 },
  { id: 'quarter-1', title: 'Quarter 1', name: 'Deep quarter', row: 'Deep', across: 0.125, y: 16.5 },
  { id: 'quarter-2', title: 'Quarter 2', name: 'Deep quarter', row: 'Deep', across: 0.375, y: 16.5 },
  { id: 'quarter-3', title: 'Quarter 3', name: 'Deep quarter', row: 'Deep', across: 0.625, y: 16.5 },
  { id: 'quarter-4', title: 'Quarter 4', name: 'Deep quarter', row: 'Deep', across: 0.875, y: 16.5 },
]

export const spotOf = ({ across, y }: Pick<Landmark, 'across' | 'y'>, fieldWidth = FIELD_WIDTH): Position =>
  snapToField({ x: across * fieldWidth, y }, undefined, fieldWidth)

// Whether this defender has it, exactly as it's drawn.
export const hasLandmark = ({ job, zone, area }: DraftPlayer, landmark: Landmark, fieldWidth = FIELD_WIDTH): boolean => {
  const spot = spotOf(landmark, fieldWidth)
  return job === 'zone' && !area && zone !== undefined && zone.x === spot.x && zone.y === spot.y
}

// Sends him there. The name goes along, since the same spot can be a third or the middle.
export const sendTo = (player: DraftPlayer, landmark: Landmark, fieldWidth = FIELD_WIDTH): DraftPlayer => ({
  ...player,
  job: 'zone',
  points: [],
  note: undefined,
  area: undefined,
  zone: spotOf(landmark, fieldWidth),
  zoneName: landmark.name,
})
