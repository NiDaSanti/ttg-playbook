import type { Play, Player } from '../types/play'

// Zones and safeties past this many yards are there for long passes.
const DEEP = 10

// Who follows a receiver, who stays deep, and who covers short areas, left to right.
export function coveringOf({ players }: Play): { man: Player[]; deep: Player[]; under: Player[] } {
  const defenders = players.filter(({ side }) => side === 'defense').sort((a, b) => a.start.x - b.start.x)
  const zoned = defenders.flatMap((player) => (typeof player.covers === 'object' ? [{ player, y: player.covers.y }] : []))
  return {
    man: defenders.filter(({ covers }) => covers === 'man'),
    deep: zoned.filter(({ y }) => y >= DEEP).map(({ player }) => player),
    under: zoned.filter(({ y }) => y < DEEP).map(({ player }) => player),
  }
}
