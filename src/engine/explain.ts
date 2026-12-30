import type { Play, Player, Side } from '../types/play'
import { shapeOf } from './curve'
import { coveringOf } from './coverage'
import { readName } from './jobs'
import { isOffTee, KICK_NAMES } from './kicks'
import { describeLine, listOf, techniquesOf } from './line'
import { isRun } from './matchup'
import { routeName, type RouteName } from './routeName'

export type Part = { title: string; text: string }

const isRoute = ({ side, path, pathType, group }: Player) =>
  side === 'offense' && group !== 'QB' && pathType !== 'block' && path.length > 1
const deepest = ({ path }: Player) => Math.max(...path.map(({ y }) => y))

// Who the quarterback looks at, in order. When nobody has said, it's short to
// deep. The hot route isn't part of it. That's only for a fast rush.
export function readsOf(play: Play): Player[] {
  if (play.category !== 'offense' || isRun(play)) return []
  const routes = play.players.filter((player) => isRoute(player) && (player.group !== 'OL'))
  const named = play.reads?.flatMap((id) => routes.filter((player) => player.id === id)) ?? []
  if (named.length > 0) return named
  return [...routes]
    .sort((a, b) => deepest(a) - deepest(b))
    .slice(0, 3)
}

const NOUNS: Partial<Record<RouteName, string>> = { Go: 'go route', In: 'in route', Flat: 'flat route', Out: 'out route', Corner: 'corner route', Post: 'post' }

function onRoute(player: Player, play: Play): string {
  const name = routeName(player, play.fieldWidth)
  return name ? ` on the ${NOUNS[name] ?? name.toLowerCase()}` : ''
}

const NAMES = { end: 'the end nobody blocks', backer: 'the linebacker nearest the throw' }

// Everyone who handles it behind the line. "Q hands it to R, and R pitches it to Z."
export function ballText({ moves = [], players }: Play): string {
  let from = players.find(({ group, side }) => group === 'QB' && side === 'offense')?.label ?? 'Q'
  const said = moves.map(({ to: id, how }) => {
    const to = players.find((player) => player.id === id)?.label ?? '?'
    const text = `${from} ${how === 'fake' ? `fakes it to ${to}` : how === 'pitch' ? `pitches it to ${to}` : `hands it to ${to}`}`
    if (how !== 'fake') from = to
    return text
  })
  return said.length > 0 ? `${said.length > 1 ? `${said.slice(0, -1).join(', ')}, and ${said.at(-1)}` : said[0]}.` : ''
}

function decideText({ decide, players, ballCarrier, passTo }: Play): string {
  const label = (id?: string) => players.find((player) => player.id === id)?.label ?? '?'
  const back = label(ballCarrier)
  return `Watch ${NAMES[decide!.key]}. If that defender goes after ${back}, ${decide!.then === 'keep' ? 'keep it and run' : `throw it to ${label(passTo)}`}. If not, let ${back} have it. Don’t decide early.`
}

function readText(play: Play): string {
  // Fakes drawn by the coach count the same as a play that's called play action.
  const isFaked = play.kind === 'play-action' || (play.moves !== undefined && play.moves.every(({ how }) => how === 'fake'))
  const [first, second, third, ...rest] = readsOf(play)
  if (!first) return 'Nobody has a route yet.'
  if (play.passTo) {
    const thrower = play.moves?.findLast(({ how }) => how !== 'fake')
    const by = play.players.find(({ id }) => id === thrower?.to)
    if (by && by.group !== 'QB') return `${ballText(play)} Then ${by.label} throws it to ${first.label}${onRoute(first, play)}. ${by.label} has to throw from behind the line, and should make it look like a run first.`
    return `${isFaked ? 'Finish the fake, then throw' : 'Throw'} it to ${first.label}${onRoute(first, play)}. This one is made for ${first.label}, so watch the defenders around that route and throw it when there’s room.`
  }
  const hot = play.players.find(({ id }) => id === play.hotReceiver)
  const said = [
    `${isFaked ? 'Finish the fake, then look' : 'Look'} for ${first.label}${onRoute(first, play)} first.`,
    second && `If ${first.label} is covered, go to ${second.label}${onRoute(second, play)}${third ? `, then ${third.label}${onRoute(third, play)}` : ''}.`,
    rest.length > 0 && `${listOf(rest)} ${rest.length > 1 ? 'are' : 'is'} next.`,
    hot && `If the rush comes fast, don’t wait. Throw the hot route to ${hot.label}${hot === first ? '' : onRoute(hot, play)} right away.`,
    'If nobody is open, throw it away.',
  ]
  return said.filter(Boolean).join(' ')
}

// The one thing to get right, picked from what's drawn.
function passKey(play: Play): string {
  const routes = play.players.filter(isRoute)
  const names = routes.map((player) => routeName(player, play.fieldWidth))
  const has = (...wanted: RouteName[]) => names.filter((name) => name && wanted.includes(name)).length
  const mover = play.players.find(({ side, motion }) => side === 'offense' && motion)
  const [first] = readsOf(play)
  if (first?.group === 'RB' && [...techniquesOf(play, false).values()].filter((name) => name === 'Pull').length > 1) {
    return `Wait until the rush is close, then drop the ball over it to ${first.label}. Throw too early and the defense has time to turn back.`
  }
  if (mover) return `Watch the defense when ${mover.label} goes in motion. If a defender follows, it’s probably man coverage.`
  if (has('Drag') >= 2) return 'The crossing receivers should pass close enough to touch. That makes their defenders run around each other.'
  if (has('Hitch', 'Curl', 'Comeback') >= 2) return 'Throw it as the receiver turns around, not after. Waiting gives the defender time to close in.'
  if (has('Go') >= 3) return 'Look at one deep safety, then throw where that safety isn’t.'
  if (has('Slant', 'Quick out') >= 1) return 'The ball comes out fast. Take a short drop and throw it on the break.'
  if (has('Flat') >= 1 && has('Corner', 'Curl', 'Out') >= 1) return 'Two routes work on one defender. If the defender stays short, throw over the top. If the defender drops, throw it short.'
  if (has('Post', 'Go') >= 1) return 'Take the deep throw only if the receiver is past the last defender. If not, come down to the shorter routes.'
  return 'Everyone should run to the full depth. Cutting a route short puts two receivers in the same place.'
}

function runPath(play: Play): string {
  const carrier = play.players.find(({ id }) => id === play.ballCarrier) ?? play.players.find((player) => isRoute(player) && player.group === 'RB')
  if (!carrier) return 'Follow the blocks.'
  const { start, path, label } = carrier
  const end = path.at(-1) ?? start
  const middle = (play.fieldWidth ?? 53.3) / 2
  const line = play.players.filter(({ group }) => group === 'OL').map(({ start: { x } }) => x)
  // Where he crosses the line of scrimmage.
  const at = path.findIndex(({ y }) => y >= 0)
  const [from, to] = [path[at - 1], path[at]]
  const crossing = from && to ? from.x + ((to.x - from.x) * (0 - from.y)) / (to.y - from.y || 1) : end.x
  const side = crossing < middle ? 'left' : 'right'
  const isWide = crossing < Math.min(middle - 3, ...line) - 1.5 || crossing > Math.max(middle + 3, ...line) + 1.5
  const [, first] = carrier.drawn ? shapeOf(start, carrier.drawn) : path
  const cuts = path.length > 2 && (first.x - start.x) * (end.x - start.x) < 0 && Math.abs(first.x - start.x) > 1
  if (cuts) return `${label} steps the wrong way first to get the defense moving, then cuts back ${end.x < first.x ? 'left' : 'right'}. Don’t rush the first step.`
  if (isWide) return `${label} heads for the ${side} edge. If the outside is open, keep going. If a defender gets there first, cut up inside.`
  if (Math.abs(crossing - middle) < 2.2) return `${label} hits the middle fast. Take the first gap that opens and don’t dance.`
  return `${label} aims just ${side} of the middle. Be patient until the blocks are set, then make one cut and go.`
}

function runKey(play: Play): string {
  const mover = play.players.find(({ id, motion }) => id === play.ballCarrier && motion)
  if (mover) return `It’s all timing. The snap should come when ${mover.label} is almost to the quarterback, already at full speed.`
  const pulls = [...techniquesOf(play, true).values()].includes('Pull')
  return pulls ? 'The runner stays behind the pulling blocker until the block is made.' : 'Hold the ball in the arm away from the defenders, and always fall forward.'
}

function optionText(play: Play): string {
  return play.players
    .flatMap((player) => {
      if (!player.option) return []
      const second = routeName({ ...player, path: player.option.path, drawn: player.option.drawn, pathType: player.option.pathType }, play.fieldWidth)
      return [`${readName(player.option)}, ${player.label} changes to ${second ? `the ${NOUNS[second] ?? second.toLowerCase()}` : 'the second assignment'}.`]
    })
    .join(' ')
}

// Linebackers go by a name.
const PROPER = /^(Mike|Sam|Will)$/

// The one on ones the coach picked. "C and FS double X."
function matchupText({ players }: Play, side: Side): string {
  const pairs = new Map<string, { name: string; by: Player[] }>()
  for (const player of players) {
    if (player.side !== side || !player.takes) continue
    const { label, name, across } = player.takes
    const key = `${label} ${across}`
    const pair = pairs.get(key) ?? { name: side === 'defense' ? label : PROPER.test(name) ? name : name.toLowerCase(), by: [] }
    pair.by.push(player)
    pairs.set(key, pair)
  }
  return [...pairs.values()]
    .map(({ name, by }) => {
      const verb = by.length > 1 ? 'double' : side === 'defense' ? 'covers' : 'blocks'
      return `${listOf(by)} ${verb} ${side === 'defense' ? name : `the ${name}`}.`
    })
    .join(' ')
}

function explainDefense(play: Play): Part[] {
  const { man, deep, under } = coveringOf(play)
  const covering =
    man.length > 0
      ? `${listOf(man)} each follow a receiver everywhere.${deep.length > 0 ? ` ${listOf(deep)} ${deep.length > 1 ? 'stay' : 'stays'} deep to help.` : ' Nobody is deep, so don’t get beat.'}`
      : [
          deep.length > 0 && `${listOf(deep)} ${deep.length > 1 ? 'split up the deep part of the field and keep' : 'takes the deep middle and keeps'} every receiver in front.`,
          under.length > 0 && `${listOf(under)} ${under.length > 1 ? 'cover areas' : 'covers the area'} underneath and break${under.length > 1 ? '' : 's'} on the throw.`,
        ].filter(Boolean).join(' ')
  const weak =
    man.length > 0
      ? `Crossing routes, which make defenders run into each other${deep.length === 0 ? ', and any deep throw' : ''}.`
      : deep.length >= 4 ? 'Short throws. There are only a few defenders underneath.'
      : deep.length === 3 ? 'The spaces between the deep defenders, and quick throws to the sideline.'
      : deep.length === 2 ? 'The deep middle, between the two safeties.'
      : 'Deep throws near the sideline.'
  const isBlitz = play.kind === 'blitz'
  const matchups = matchupText(play, 'defense')
  return [
    { title: 'Up front', text: describeLine(play, false) ?? '' },
    ...(covering ? [{ title: 'Coverage', text: covering }] : []),
    ...(matchups ? [{ title: 'Matchups', text: matchups }] : []),
    { title: 'Weak spot', text: `${weak}${isBlitz ? ' If the blitz doesn’t get there in time, whoever the blitzer left is open.' : ''}` },
  ]
}

// The kicking game, one part for each team.
function explainKick(play: Play): Part[] {
  const { kick, players, rushers = [] } = play
  if (!kick) {
    const [fake] = explain({ ...play, category: 'offense', moves: undefined, players: players.filter(({ side }) => side === 'offense') })
    return [
      { title: 'The fake', text: 'Line up exactly like you do for the real kick, and take the same first step. It only works if it looks the same.' },
      ...(fake ? [{ title: isRun(play) ? 'The runner' : 'The throw', text: fake.text }] : []),
      { title: 'Key to it', text: 'Look at how they line up first. If they’re not rushing or they leave somebody open, it’s there. If not, just kick it.' },
    ]
  }
  const by = players.find(({ id }) => id === kick.by)
  const returner = players.find(({ id }) => id === kick.returner)
  const { x, y } = kick.to
  const width = play.fieldWidth ?? 53.3
  const where = x < width * 0.3 ? 'toward the left sideline' : x > width * 0.7 ? 'toward the right sideline' : 'down the middle'
  const rushing = players.filter(({ id }) => rushers.includes(id)).length
  const kicking =
    kick.type === 'field-goal' ? `${by?.label ?? 'K'} kicks it as soon as the ball is down. Everyone else holds the inside gap and doesn’t chase anybody outside.`
    : `${by?.label ?? 'K'} kicks it ${where}, about ${Math.round(y)} yards. ${kick.type === 'onside' ? 'The first ones there block, and the next ones go for the ball. It has to go 10 yards first.' : `${isOffTee(kick) ? 'Everyone' : 'Block first, then everyone'} runs down in their own lane, so there’s no hole to run through.`}`
  const receiving = [
    !isOffTee(kick) && `${rushing} rush${rushing === 1 ? 'es' : ''}.`,
    kick.type === 'field-goal' ? 'Aim for a spot in front of the ball, with your hands up. The rest watch for a fake.'
    : kick.type === 'onside' ? 'Go to the ball and fall on it. Don’t try to run with it.'
    : returner ? `${returner.label} catches it, and the rest run back and block for ${returner.label}.` : 'Nobody is back, so get out of the way of the ball if it isn’t blocked.',
  ].filter(Boolean).join(' ')
  const key =
    kick.type === 'field-goal' ? 'Snap, hold and kick should take about 1.3 seconds. Practice it with a watch.'
    : kick.type === 'onside' ? 'Nobody can be past the ball when it’s kicked, and it has to go 10 yards or be touched by the other team.'
    : kick.type === 'punt' ? 'Get it away in about 2 seconds. High is better than long, since it gives everyone time to get there.'
    : 'High is better than long. The longer it’s in the air, the closer everyone is when it’s caught.'
  const sides = [{ title: 'Kicking team', text: kicking }, { title: kick.type === 'field-goal' ? 'Rushing team' : 'Receiving team', text: receiving }]
  return [
    ...(kick.side === 'defense' ? sides.reverse() : sides),
    { title: 'Key to it', text: kick.side === 'defense' && kick.type !== 'field-goal' && returner ? 'Catch it first, every time. Look at who’s coming after you have it.' : `${KICK_NAMES[kick.type]}: ${key[0].toLowerCase()}${key.slice(1)}` },
  ]
}

// How the play works, for someone who's never run it. Read from the drawing, so it's
// right for a coach's own plays too, and changes when they do.
export function explain(play: Play): Part[] {
  if (play.players.length === 0) return []
  if (play.category === 'special-teams') return explainKick(play)
  if (play.category === 'defense') return explainDefense(play)
  const isRunning = isRun(play)
  const line = describeLine(play, isRunning)
  const choice = optionText(play)
  const ball = play.moves && !(play.passTo && play.moves.some(({ how }) => how !== 'fake')) ? ballText(play) : ''
  const matchups = matchupText(play, 'offense')
  return [
    ...(play.decide ? [{ title: 'Quarterback', text: decideText(play) }] : []),
    ...(ball ? [{ title: 'The ball', text: ball }] : []),
    isRunning ? { title: 'The runner', text: runPath(play) } : { title: 'Quarterback', text: readText(play) },
    ...(line ? [{ title: 'The line', text: line }] : []),
    ...(matchups ? [{ title: 'Blocks', text: matchups }] : []),
    ...(choice ? [{ title: 'Second choice', text: choice }] : []),
    { title: 'Key to it', text: isRunning ? runKey(play) : passKey(play) },
  ]
}

