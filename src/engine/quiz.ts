import type { Play, Player } from '../types/play'
import { coveringOf } from './coverage'
import { readsOf } from './explain'
import { jobOf, readName } from './jobs'
import { isRun } from './matchup'
import { routeName, type RouteName } from './routeName'
import { zonesOf } from './zones'

export type Question = { text: string; choices: string[]; answer: string; why: string }

// Routes a player could mix up with this one.
const ALIKE: Record<RouteName, [RouteName, RouteName]> = {
  Hitch: ['Curl', 'Slant'], Slant: ['Post', 'In'], Out: ['Corner', 'Quick out'], In: ['Drag', 'Post'], Curl: ['Hitch', 'Comeback'],
  Comeback: ['Curl', 'Out'], Post: ['Slant', 'Corner'], Corner: ['Post', 'Out'], Go: ['Post', 'Comeback'], Drag: ['In', 'Flat'],
  Flat: ['Drag', 'Wheel'], 'Quick out': ['Out', 'Flat'], Wheel: ['Flat', 'Go'], Angle: ['Flat', 'Wheel'],
}
const ZONES = ['Deep third', 'Flat', 'Deep half', 'Deep middle']
// How close to the middle a run still counts as going there, in yards.
const MIDDLE = 2.2

// This route and two it could be mistaken for.
export const routesLike = (route: RouteName, seed: string) => mix([route, ...ALIKE[route]], seed)

// Where a run crosses the line, as the offense sees it.
export function runSide(play: Play): 'Left' | 'Middle' | 'Right' | undefined {
  const runner = play.players.find(({ id }) => id === play.ballCarrier)
  if (!runner) return undefined
  const middle = (play.fieldWidth ?? 53.3) / 2
  const { path } = runner
  const at = path.findIndex(({ y }) => y >= 0)
  const [from, to] = [path[at - 1], path[at]]
  const x = from && to ? from.x + ((to.x - from.x) * (0 - from.y)) / (to.y - from.y || 1) : (path.at(-1) ?? runner.start).x
  return Math.abs(x - middle) < MIDDLE ? 'Middle' : x < middle ? 'Left' : 'Right'
}

// Mixed up, but the same every time for this player, so the answer isn't always first.
function mix(choices: string[], seed: string): string[] {
  let hash = 7
  for (const letter of seed) hash = (hash * 31 + letter.charCodeAt(0)) >>> 0
  const at = hash % choices.length
  return [...choices.slice(at), ...choices.slice(0, at)]
}

// What this player has to know to run the play, read from the drawing. The most important
// comes first. Empty for someone with nothing to do.
export function questionsFor(player: Player, play: Play): Question[] {
  const { id, side, group, path, pathType, option, covers, takes } = player
  const why = jobOf(player, play)
  const ask = (text: string, answer: string, others: string[], reason = why): Question[] => {
    const wrong = [...new Set(others)].filter((other) => other !== answer).slice(0, 2)
    return wrong.length > 0 ? [{ text, answer, why: reason, choices: mix([answer, ...wrong], `${play.name} ${player.label} ${id} ${text}`) }] : []
  }
  const labels = (players: Player[]) => players.filter((other) => other.id !== id).map(({ label }) => label)

  if (side === 'defense') {
    const job = ask(
      'What’s your job on this one?',
      play.rushers?.includes(id) || !covers ? 'Rush' : covers === 'man' ? 'Cover one player' : 'Cover an area',
      ['Rush', 'Cover one player', 'Cover an area'],
    )
    if (covers === 'man') {
      const receivers = play.players.filter((other) => other.side === 'offense' && ['WR', 'TE', 'RB'].includes(other.group))
      return [...(takes ? ask('Who do you cover?', takes.label, labels(receivers)) : []), ...job]
    }
    if (typeof covers === 'object') {
      const zones = zonesOf(play)
      const mine = zones.find(({ playerId }) => playerId === id)
      return [...job, ...(mine ? ask('Which zone is yours?', mine.name, [...zones.map(({ name }) => name), ...ZONES]) : [])]
    }
    // Drawn by hand, with nothing said about covering anyone.
    return play.rushers?.includes(id) || coveringOf(play).man.length === 0 && !play.rushers ? job : []
  }

  if (id === play.ballCarrier) {
    return ask('You have the ball. Where do you run?', runSide(play)!, ['Left', 'Middle', 'Right'])
  }

  if (group === 'QB') {
    const carrier = play.players.find((other) => other.id === play.ballCarrier)
    const receivers = play.players.filter((other) => other.side === 'offense' && ['WR', 'TE', 'RB'].includes(other.group))
    if (carrier && play.decide) {
      const { key, then } = play.decide
      return ask(`${key === 'end' ? 'The end' : 'The linebacker'} goes after ${carrier.label}. What do you do?`, then === 'keep' ? 'Keep it' : 'Throw it', ['Keep it', 'Throw it', 'Hand it off'])
    }
    if (carrier) return ask('Who gets the ball?', carrier.label, labels(receivers))
    const [first, ...later] = readsOf(play)
    const hot = play.players.find((other) => other.id === play.hotReceiver)
    return [
      ...(first && play.passTo ? ask('Who gets the pass?', first.label, labels(receivers)) : first ? ask('Who do you look at first?', first.label, labels([...later, ...receivers]), `Look for ${first.label} first.`) : []),
      ...(hot ? ask('The rush is coming fast. Who gets the ball?', hot.label, labels([...receivers].reverse()), `${hot.label} is the hot route.`) : []),
    ]
  }

  const isBlocking = pathType === 'block' || (group === 'OL' && path.length < 2)
  if (isBlocking) {
    return ask('What’s your block on this one?', isRun(play) ? 'Run block' : 'Pass block', ['Run block', 'Pass block'])
  }

  const name = routeName(player, play.fieldWidth)
  const second = option && option.pathType !== 'block' ? routeName({ ...player, path: option.path, drawn: option.drawn, pathType: option.pathType }, play.fieldWidth) : undefined
  const route = name ? ask('What route do you run?', name, ALIKE[name]) : []
  if (option && second && name && second !== name) {
    return [...ask(`${readName(option)}, what do you run?`, second, [name, ...ALIKE[second]]), ...route]
  }
  if (name) return route
  if (path.length < 2) return []
  if (play.kind === 'play-action' && group === 'RB') return ask('Do you get the ball?', 'No, I fake it', ['Yes'])
  const deep = Math.round(Math.max(...path.map(({ y }) => y)))
  return deep >= 2 ? ask('How deep do you go?', `${deep} yards`, [`${deep + 5} yards`, deep > 7 ? `${deep - 5} yards` : `${deep + 10} yards`]) : []
}
