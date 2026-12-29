import { z } from 'zod'
import { savedOne } from '../storage/savedOne'
import type { Player } from '../types/play'

const saved = savedOne('mySpot', z.object({ side: z.string(), group: z.string(), label: z.string() }))

// The position picked on the last play someone was sent, so they only say it once.
export function findMySpot(players: Player[]): Player | undefined {
  const spot = saved.read()
  return spot && players.find(({ side, group, label }) => side === spot.side && group === spot.group && label === spot.label)
}

// If the browser won't keep it, they pick again next time. Nothing is lost.
export function keepMySpot({ side, group, label }: Player) {
  saved.write({ side, group, label })
}
