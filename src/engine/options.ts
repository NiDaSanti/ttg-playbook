import type { OptionWhen, Play, Player } from '../types/play'

const FEW = 4

// What most of the defenders in coverage are doing. Run fronts are left out: their
// coverage isn't the point, and neither answer would be fair.
export function coverageOf({ kind, players }: Play): 'man' | 'zone' | undefined {
  if (kind === 'front') return undefined
  const defenders = players.filter(({ side }) => side === 'defense')
  if (defenders.filter(({ covers }) => covers === 'man').length >= FEW) return 'man'
  if (defenders.filter(({ covers }) => typeof covers === 'object').length >= FEW) return 'zone'
  return undefined
}

// Four rush on a normal pass play. More than that is a blitz.
const BLITZ = 5

// A cornerback this close to the line is pressing.
const PRESS = 3.5
// How far to the side, in yards, a defender can be and still be across from a receiver.
const ACROSS = 7

function shows(defense: Play, when: OptionWhen, { start }: Player): boolean {
  if (when === 'press' || when === 'off') {
    const aside = (other: Player) => Math.abs(other.start.x - start.x)
    const [across] = defense.players
      .filter((other) => other.group === 'DB' && aside(other) <= ACROSS)
      .sort((a, b) => aside(a) - aside(b))
    return across !== undefined && (across.start.y <= PRESS) === (when === 'press')
  }
  if (when === 'blitz') {
    return (defense.rushers?.length ?? defense.players.filter(({ group }) => group === 'DL').length) >= BLITZ
  }
  return coverageOf(defense) === when
}

const takeOption = (player: Player): Player => {
  const { option, ...rest } = player
  // His note is about the first assignment, so the second is read from the drawing.
  return option ? { ...rest, job: undefined, path: option.path, drawn: option.drawn, pathType: option.pathType } : player
}

// Everyone's second assignment at once, to watch it without a defense.
export const withOptions = (play: Play): Play => ({ ...play, players: play.players.map(takeOption) })

// The play as it's run against this defense: each option is taken if his read is there.
export function runOptions(play: Play, defense: Play): { play: Play; taken: Player[] } {
  const taken = play.players.filter((player) => player.option && shows(defense, player.option.when, player))
  if (!play.players.some(({ option }) => option)) return { play, taken }
  const players = play.players.map((player) =>
    taken.includes(player) ? takeOption(player) : { ...player, option: undefined },
  )
  return { play: { ...play, players }, taken }
}
