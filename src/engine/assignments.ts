import type { DraftPlayer } from '../types/draft'
import type { Group, Play, Player } from '../types/play'
import { isBlocking } from './draft'
import { routeName } from './routeName'
import { zonesOf } from './zones'

// The people with the ball first, the line last. Left to right within a position.
const ORDER: Group[] = ['QB', 'RB', 'WR', 'TE', 'OL', 'DL', 'LB', 'DB']
export const inOrder = <P extends Pick<Player, 'group' | 'start'>>(players: P[]): P[] =>
  [...players].sort((a, b) => ORDER.indexOf(a.group) - ORDER.indexOf(b.group) || a.start.x - b.start.x)

// Whether the coach still has to say what this player does. Linemen block and the
// quarterback has the ball, so they're fine as they are.
export const needsJob = (player: DraftPlayer): boolean =>
  player.points.length === 0 &&
  !player.carries &&
  !player.note &&
  (player.side === 'defense' ? !player.job && player.group !== 'DL' : player.group !== 'QB' && !isBlocking(player))

// An assignment in a word or two, for a small button.
export function shortJob(player: Player, play: Play): string {
  const { id, side, group, path, pathType, covers, takes } = player
  if (play.kick) {
    if (id === play.kick.by) return 'Kicks it'
    if (id === play.kick.returner) return 'Returns it'
    if (side === 'defense' && !play.rushers?.includes(id)) return 'Blocks'
    if (side === 'offense') return group === 'QB' ? 'Holds' : pathType === 'block' || path.length === 0 ? 'Block' : 'Runs down'
  }
  if (player.pushes) return 'Push'
  if (side === 'defense') {
    if (play.rushers?.includes(id)) return 'Rush'
    if (covers === 'man') return takes ? `Man on ${takes.label}` : 'Man'
    if (covers) return zonesOf(play).find(({ playerId }) => playerId === id)?.name ?? 'Zone'
    return path.length > 0 ? 'Drawn' : group === 'DL' ? 'Rush' : 'No job yet'
  }
  if (id === play.ballCarrier) return 'Has the ball'
  if (pathType === 'block' || (group === 'OL' && path.length === 0)) return takes ? `Block ${takes.label}` : 'Block'
  if (group === 'QB') return path.length > 0 ? 'Drop' : 'Throws'
  return path.length > 0 ? (routeName(player, play.fieldWidth) ?? 'Own route') : 'No job yet'
}
