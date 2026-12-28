import type { Player } from '../../types/play'

// How close a tap must be to a player, in pixels.
const REACH = 28

// The player nearest a tap on the overhead field. Players move, so this looks at where
// each one is on screen right now.
export function nearestMarker(field: Element, players: Player[], x: number, y: number, reach = REACH): Player | undefined {
  const near = players
    .map((player) => {
      const box = field.querySelector(`[data-player="${CSS.escape(player.id)}"]`)?.getBoundingClientRect()
      return { player, away: box ? Math.hypot(x - box.x - box.width / 2, y - box.y - box.height / 2) : Infinity }
    })
    .sort((a, b) => a.away - b.away)[0]
  return near && near.away < reach ? near.player : undefined
}
