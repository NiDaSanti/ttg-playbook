import { FIELD_WIDTH } from '../engine/coords'
import { addLineUp, defenderJob, snapToField } from '../engine/draft'
import { ELEVEN } from '../engine/league'
import type { DraftPlayer } from '../types/draft'
import type { Side } from '../types/play'
import { plays } from './plays'

// Lineups to start a drawing from. Each one is read from a built-in play, so fixing
// that play fixes it here too.
export const FORMATIONS: { name: string; side: Side; playId: string }[] = [
  { name: 'Shotgun', side: 'offense', playId: 'slant' },
  { name: 'Pistol', side: 'offense', playId: 'pistol-smash' },
  { name: 'Singleback', side: 'offense', playId: 'play-action-boot' },
  { name: 'I-Form', side: 'offense', playId: 'power' },
  { name: '4-3 Cover 2', side: 'defense', playId: 'cover-2' },
  { name: '4-3 Cover 3', side: 'defense', playId: 'cover-3' },
  { name: '4-3 Cover 4', side: 'defense', playId: 'cover-4' },
  { name: '4-3 2-Man', side: 'defense', playId: '2-man' },
]

// Only full teams have built-in plays to read from.
export const formationsFor = (side: Side, teamSize: number) =>
  teamSize === ELEVEN ? FORMATIONS.filter((formation) => formation.side === side) : []

// How far from the middle players keep their spacing on a narrow field, in yards.
const BOX = 9

// Puts one side in a formation, in place of whoever was there. Defenders bring their
// jobs along. Nobody has a path yet.
export function lineUpIn(
  players: DraftPlayer[],
  name: string,
  fieldWidth = FIELD_WIDTH,
): DraftPlayer[] {
  const formation = FORMATIONS.find((option) => option.name === name)
  const play = plays.find(({ id }) => id === formation?.playId)
  if (!formation || !play) return players
  const place = <T extends { x: number; y: number }>(at: T) => {
    if (fieldWidth === FIELD_WIDTH) return { x: at.x, y: at.y }
    const from = at.x - FIELD_WIDTH / 2
    const share = (fieldWidth / 2 - BOX) / (FIELD_WIDTH / 2 - BOX)
    const spread = Math.sign(from) * (BOX + (Math.abs(from) - BOX) * share)
    const x = fieldWidth / 2 + (Math.abs(from) > BOX ? spread : from)
    return snapToField({ x, y: at.y }, undefined, fieldWidth)
  }
  return addLineUp(
    players.filter(({ side }) => side !== formation.side),
    play.players
      .filter(({ side }) => side === formation.side)
      .map((player) => {
        const { job, zone } = defenderJob(player, play)
        return {
          label: player.label,
          group: player.group,
          start: place(player.start),
          job,
          zone: zone && place(zone),
        }
      }),
  )
}
