import type { Group, Play, Player, Side } from '../types/play'
import { inOrder, shortJob } from './assignments'
import { readsOf } from './explain'
import { positionName } from './jobs'
import { isRun } from './matchup'
import { runSide } from './quiz'
import { routeName } from './routeName'

// What one player does on each play, short enough for a wristband.

// For a play that doesn't have this position.
export const NOT_IN = '—'

function jobIn(player: Player, play: Play): string {
  const { id, side, group, option, path, motion } = player
  const job = shortJob(player, play)
  if (side === 'defense') return job === 'No job yet' ? NOT_IN : job === 'Drawn' ? 'See play' : job
  if (id === play.ballCarrier) return group === 'QB' ? `Keep it ${runSide(play)!.toLowerCase()}` : `Run ${runSide(play)!.toLowerCase()}`
  if (group === 'QB') {
    const carrier = play.players.find((other) => other.id === play.ballCarrier)
    if (carrier) return play.decide ? `Read ${play.decide.key}` : `Give to ${carrier.label}`
    const looks = readsOf(play).slice(0, 2).map(({ label }) => label)
    return looks.length > 0 ? `Look ${looks.join(', ')}` : 'Throw'
  }
  if (play.moves?.some(({ to, how }) => to === id && how === 'fake')) return 'Fake run'
  if (job === 'Own route' && group === 'RB' && play.kind === 'play-action') return 'Fake run'
  if (job === 'Block') return isRun(play) ? 'Run block' : 'Pass block'
  if (job === 'No job yet') return NOT_IN
  const deep = Math.round(Math.max(0, ...path.map(({ y }) => y)))
  const main = job === 'Own route' ? (deep > 0 ? `Go ${deep} yd` : 'See play') : job
  const second = option && option.pathType !== 'block' ? routeName({ ...player, path: option.path, drawn: option.drawn }, play.fieldWidth) : undefined
  return `${motion ? 'Motion, ' : ''}${main}${second && second !== main ? ` or ${second}` : ''}`
}

// By the letter on the drawing. With two of them, like the tackles, each side has its own if
// they aren't the same.
export function wristJob(label: string, play: Play): string {
  const mine = play.players.filter((player) => player.side === play.category && player.label === label).sort((a, b) => a.start.x - b.start.x)
  const jobs = mine.map((player) => jobIn(player, play))
  if (new Set(jobs).size < 2) return jobs[0] ?? NOT_IN
  return jobs.length === 2 ? `L ${jobs[0]}, R ${jobs[1]}` : [...new Set(jobs)].join(', ')
}

const SIDES = /^(Left|Right) /

// Every position on these plays, the ones with the ball first.
export function positionsOn(plays: Play[], side: Side): { label: string; name: string }[] {
  const found = new Map<string, { label: string; name: string; group: Group; start: Player['start'] }>()
  for (const play of plays) {
    const team = play.players.filter((player) => player.side === side)
    for (const player of team) {
      if (found.has(player.label)) continue
      const name = positionName(player, team).replace(SIDES, '')
      found.set(player.label, { label: player.label, name: name[0].toUpperCase() + name.slice(1), group: player.group, start: player.start })
    }
  }
  return inOrder([...found.values()]).map(({ label, name }) => ({ label, name }))
}
