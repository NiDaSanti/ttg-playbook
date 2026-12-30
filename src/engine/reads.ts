import type { DraftPlayer } from '../types/draft'
import { canBeHot } from '../types/play'

export const ORDINALS = ['1st', '2nd', '3rd', '4th', '5th']
// Deeper than this and the rush is there before the ball is.
const QUICK = 10

const ahead = ({ start, points }: DraftPlayer) => Math.max(...points.map(({ y }) => y), start.y)
const byRead = (a: DraftPlayer, b: DraftPlayer) => a.read! - b.read!

// Someone running a route who's allowed to catch it.
export const canGetPass = (player: DraftPlayer, teamSize: number): boolean =>
  player.side === 'offense' && canBeHot(player.group, teamSize) && player.pathType === 'route' && player.points.length > 0 && !player.carries

// The ones the quarterback looks at, first to last, then everyone else left to right.
export function passOrder(players: DraftPlayer[], teamSize: number): { reads: DraftPlayer[]; rest: DraftPlayer[] } {
  const open = players.filter((player) => canGetPass(player, teamSize))
  return {
    reads: open.filter(({ read }) => read).sort(byRead),
    rest: open.filter(({ read }) => !read).sort((a, b) => a.start.x - b.start.x),
  }
}

// Who the coach wants it thrown to. Not anymore if he blocks now, or someone runs the ball,
// unless the quarterback can pull it back and throw.
export const targetOf = (players: DraftPlayer[], teamSize: number): DraftPlayer | undefined =>
  players.some(({ carries, side }) => carries && side === 'offense') && !players.some(({ decide }) => decide?.then === 'throw') ? undefined : players.find((player) => player.target && canGetPass(player, teamSize))

// Only one player at a time. With nobody, the quarterback goes back to reading the defense.
export const pickTarget = (players: DraftPlayer[], id?: string): DraftPlayer[] =>
  players.map((player) => ({ ...player, target: player.id === id || undefined }))

// Numbers them 1, 2, 3 with no gaps. Anyone left out isn't looked at.
export function setOrder(players: DraftPlayer[], ids: string[]): DraftPlayer[] {
  const order = ids.slice(0, ORDINALS.length)
  return players.map((player) => ({ ...player, read: order.includes(player.id) ? order.indexOf(player.id) + 1 : undefined }))
}

// Only one hot route. Picking the one that's on turns it off.
export const pickHot = (players: DraftPlayer[], id: string): DraftPlayer[] =>
  players.map((player) => ({ ...player, hot: player.id === id && !player.hot }))

// The hot route is thrown right away, so a long one doesn't work.
export const isQuick = (player: DraftPlayer): boolean => ahead(player) <= QUICK && !player.wait

export const quickest = (players: DraftPlayer[], teamSize: number): DraftPlayer | undefined =>
  players
    .filter((player) => canGetPass(player, teamSize) && isQuick(player))
    // Gaining a few yards is better than catching it behind the line.
    .sort((a, b) => Number(ahead(b) > 1) - Number(ahead(a) > 1) || ahead(a) - ahead(b))[0]
