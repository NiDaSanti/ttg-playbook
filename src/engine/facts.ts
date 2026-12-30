import { canBeHot, type Play, type Player, type Situation } from '../types/play'
import { KICK_NAMES } from './kicks'
import { ELEVEN, SMALL_TEAM } from './league'

// What each situation is called, in a league with this many yards to a first down.
export function situationNames(firstDown: number): Record<Situation, string> {
  return {
    first: `1st & ${firstDown}`,
    short: 'Short yardage',
    medium: '3rd & medium',
    long: '3rd & long',
    'red-zone': 'Red zone',
  }
}

export type Fact = { label: string; value: string }

// The box runs just past each end of the line, tight end included, in yards.
const BOX_DEPTH = 6
const BOX_MARGIN = 4
// A safety this far off the ball at the snap is "high".
const HIGH = 11

const count = (players: Player[], test: (player: Player) => boolean) =>
  players.filter(test).length

// Everyone worth watching: whoever gets the pass, the ball carrier or the rushers.
export function playersToWatch({ passTo, hotReceiver, ballCarrier, moves = [], rushers = [], kick }: Play): Set<string> {
  if (kick) return new Set([kick.by, kick.returner].filter((id) => id !== undefined))
  return new Set([passTo, hotReceiver, ballCarrier, ...moves.map(({ to }) => to), ...rushers].filter((id) => id !== undefined))
}

// Read from where the quarterback and running backs line up.
export function formationOf(play: Play): string | undefined {
  const qb = play.players.find((player) => player.group === 'QB')
  if (!qb) return undefined
  const behind = count(
    play.players,
    ({ group, start }) =>
      group === 'RB' && Math.abs(start.x - qb.start.x) < 1 && start.y < qb.start.y,
  )
  if (qb.start.y > -3.5) return behind > 1 ? 'I-Form' : 'Under center'
  return behind > 0 ? 'Pistol' : 'Shotgun'
}

// Coaches only count backs and tight ends this way on bigger teams.
const isSmall = ({ teamSize = ELEVEN }: Play) => teamSize <= SMALL_TEAM
const hasPersonnel = (play: Play) => play.category === 'offense' && !isSmall(play)

// Running backs, then tight ends. "21" is two backs and one tight end.
export function personnelOf(play: Play): string {
  const offense = play.players.filter((player) => player.side === 'offense')
  return `${count(offense, (p) => p.group === 'RB')}${count(offense, (p) => p.group === 'TE')}`
}

export function highSafeties(play: Play): number {
  return count(play.players, ({ side, start }) => side === 'defense' && start.y >= HIGH)
}

function boxCount(play: Play): number {
  const line = play.players
    .filter(({ group }) => group === 'OL' || group === 'TE')
    .map(({ start }) => start.x)
  if (line.length === 0) return 0
  const left = Math.min(...line) - BOX_MARGIN
  const right = Math.max(...line) + BOX_MARGIN
  return count(
    play.players,
    ({ side, start }) =>
      side === 'defense' && start.y <= BOX_DEPTH && start.x >= left && start.x <= right,
  )
}

function offenseFacts(play: Play): Fact[] {
  const offense = play.players.filter((player) => player.side === 'offense')
  const formation = play.category === 'offense' ? formationOf(play) : undefined
  const facts: Fact[] = [
    ...(formation ? [{ label: 'Formation', value: formation }] : []),
    ...(hasPersonnel(play) ? [{ label: 'Personnel', value: personnelOf(play) }] : []),
  ]
  const blocking = count(
    offense,
    ({ group, path, pathType }) =>
      pathType === 'block' || (group === 'OL' && !(isSmall(play) && path.length > 0)),
  )
  const routes = offense.filter(
    ({ id, group, path, pathType }) =>
      canBeHot(group, play.teamSize) &&
      path.length > 0 &&
      pathType !== 'block' &&
      id !== play.ballCarrier,
  )
  if (routes.length > 0) {
    const deepest = Math.max(...routes.flatMap(({ path }) => path.map(({ y }) => y)))
    facts.push({ label: 'Routes', value: String(routes.length) })
    if (deepest > 0) facts.push({ label: 'Deepest', value: `${Math.round(deepest)} yd` })
  }
  return [...facts, { label: 'Blocking', value: String(blocking) }]
}

function defenseFacts(play: Play): Fact[] {
  const defense = play.players.filter((player) => player.side === 'defense')
  const line = count(defense, (player) => player.group === 'DL')
  const backers = count(defense, (player) => player.group === 'LB')
  const facts: Fact[] = [{ label: 'Front', value: `${line}-${backers}` }]
  if (play.rushers) {
    facts.push(
      { label: 'Rushing', value: String(play.rushers.length) },
      { label: 'Covering', value: String(defense.length - play.rushers.length) },
    )
  }
  const box = boxCount(play)
  if (box > 0) facts.push({ label: 'In the box', value: String(box) })
  return [...facts, { label: 'Safeties', value: `${highSafeties(play)} high` }]
}

// The numbers a coach checks first, for the side being taught.
export function factsOf(play: Play): Fact[] {
  if (play.category === 'special-teams') {
    const { kick, players, rushers = [] } = play
    const kicking = count(players, ({ side }) => side === 'offense')
    return [
      { label: 'Kind', value: kick ? KICK_NAMES[kick.type] : 'Fake' },
      ...(kick && kick.type !== 'field-goal' ? [{ label: 'Kicked to', value: `${Math.round(kick.to.y)} yd` }] : []),
      { label: 'Kicking', value: String(kicking) },
      { label: 'Receiving', value: String(players.length - kicking) },
      ...(rushers.length > 0 ? [{ label: 'Rushing', value: String(rushers.length) }] : []),
    ]
  }
  return play.category === 'defense' ? defenseFacts(play) : offenseFacts(play)
}

// The same, short enough for a card.
export function summaryOf(play: Play): string {
  if (play.category === 'defense') {
    const high = `${highSafeties(play)} high`
    return play.rushers ? `${play.rushers.length} rush · ${high}` : high
  }
  if (play.category === 'special-teams') return play.kick ? KICK_NAMES[play.kick.type] : 'Fake'
  const formation = formationOf(play)
  const who = isSmall(play) ? `${play.teamSize} players` : `${personnelOf(play)} pers.`
  return [formation, who].filter(Boolean).join(' · ')
}
