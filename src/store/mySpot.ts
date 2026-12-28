import { z } from 'zod'
import type { Player } from '../types/play'

const KEY = 'ttg-my-spot'
const spotSchema = z.object({ side: z.string(), group: z.string(), label: z.string() })

// The position picked on the last play someone was sent, so they only say it once.
export function findMySpot(players: Player[]): Player | undefined {
  try {
    const spot = spotSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null')).data
    return spot && players.find(({ side, group, label }) => side === spot.side && group === spot.group && label === spot.label)
  } catch {
    return undefined
  }
}

export function keepMySpot({ side, group, label }: Player) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ side, group, label }))
  } catch {
    // They'll have to pick again next time. Nothing is lost.
  }
}
