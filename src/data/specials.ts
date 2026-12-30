import { FIELD_WIDTH } from '../engine/coords'
import { addLineUp, newDraft, snapToField, type LinedUp } from '../engine/draft'
import type { Draft, DraftPlayer } from '../types/draft'
import type { Group, Kick, Position, Side } from '../types/play'

// The kicking game. Each one has both teams drawn, since a kick makes no sense alone. The team
// that kicks is the offense, and the other one is the defense.

export type SpecialKind = Pick<Draft, 'teamSize' | 'fieldWidth' | 'format'>
export type Special = {
  name: string
  about: string
  // What happens, for the play's page.
  how: string
  side: Side
  group: 'Kickoff' | 'Punt' | 'Field goal'
}

export const SPECIALS: Special[] = [
  { name: 'Kickoff, Deep Middle', about: 'Kick it long and cover it', how: 'Kick it deep and run down in lanes, so there’s nowhere to go. The two on the ends keep everything inside them.', side: 'offense', group: 'Kickoff' },
  { name: 'Kickoff, Left Corner', about: 'Pin them on one side', how: 'Kick it to the corner. The sideline is one more tackler, so everyone leans that way.', side: 'offense', group: 'Kickoff' },
  { name: 'Onside Kick', about: 'Try to get it back', how: 'A short, high bounce that goes 10 yards. The first ones there block, and the next ones go for the ball. The other team still gets most of these, so save it for when you need it.', side: 'offense', group: 'Kickoff' },
  { name: 'Kickoff Return, Middle', about: 'Up behind the wedge', how: 'Everyone drops back to the middle and blocks straight ahead. The returner runs up right behind them.', side: 'defense', group: 'Kickoff' },
  { name: 'Kickoff Return, Right', about: 'Start left, go right', how: 'The returner takes two steps one way, then follows a wall of blockers up the right side.', side: 'defense', group: 'Kickoff' },
  { name: 'Punt', about: 'Protect, then cover', how: 'Block first. Once it’s kicked, everyone runs down, and the two gunners should get there with the ball.', side: 'offense', group: 'Punt' },
  { name: 'Punt, Right Corner', about: 'Aim for the sideline', how: 'Punt it toward the corner so there’s little room to run it back, or none at all.', side: 'offense', group: 'Punt' },
  { name: 'Punt Return, Left', about: 'A wall up one side', how: 'Slow down the gunners and set up a wall on the left. The returner gets to it and turns up.', side: 'defense', group: 'Punt' },
  { name: 'Punt Block', about: 'Send almost everybody', how: 'Send more than they can block, and get a hand in front of the punter. Nobody is back to help if it doesn’t work.', side: 'defense', group: 'Punt' },
  { name: 'Fake Punt Pass', about: 'The punter throws it', how: 'It looks like a punt, but a gunner turns around and the punter throws to them.', side: 'offense', group: 'Punt' },
  { name: 'Fake Punt Run', about: 'Run it off tackle', how: 'It looks like a punt, and most of them are already running back to block. Run it off tackle right away. It’s for when you need a yard or two.', side: 'offense', group: 'Punt' },
  { name: 'Field Goal', about: 'Snap, hold, kick', how: 'Hold the inside gaps for a second and a half. That’s all it takes to get the kick away.', side: 'offense', group: 'Field goal' },
  { name: 'Field Goal Block', about: 'Come hard off the edge', how: 'Push the middle back and send one more than they have on the edge. Aim in front of the ball.', side: 'defense', group: 'Field goal' },
  { name: 'Fake Field Goal', about: 'The holder throws it', how: 'The holder stands up with the ball and throws to the end who slipped out.', side: 'offense', group: 'Field goal' },
]

const MIDDLE = FIELD_WIDTH / 2
type Extra = Partial<DraftPlayer>
type Spot = [x: number, y: number]

// Flag teams don't kick, and arena teams don't punt.
export function specialsFor({ teamSize, format }: Pick<SpecialKind, 'teamSize' | 'format'>): Special[] {
  if (teamSize === 5 || teamSize === 7) return []
  return SPECIALS.filter(({ group }) => format !== 'arena' || group !== 'Punt')
}

type Setup = { players: DraftPlayer[]; kick?: Kick }

export function setUp({ name, side }: Special, { teamSize, fieldWidth }: SpecialKind): Setup {
  const men: LinedUp[] = []
  // What each one is called here, in the same order.
  const keys: string[] = []
  // Yards from the middle on a full field. On a narrow one, everyone wide comes in.
  const squeeze = (x: number) => {
    const box = 8
    if (Math.abs(x) <= box) return x
    return Math.sign(x) * (box + ((Math.abs(x) - box) * (fieldWidth / 2 - box)) / (MIDDLE - box))
  }
  const at = ([x, y]: Spot): Position => snapToField({ x: fieldWidth / 2 + squeeze(x), y }, undefined, fieldWidth)
  const add = (key: string, label: string, group: Group, spot: Spot, path: Spot[] = [], extra: Extra = {}) => {
    keys.push(key)
    men.push({ label, group, start: at(spot), points: path.map(at), ...extra })
  }
  const block: Extra = { pathType: 'block' }
  const rush: Extra = { job: 'rush' }
  const small = teamSize < 9
  // A pair, one on each side.
  const both = (label: string, group: Group, [x, y]: Spot, path: Spot[] = [], extra: Extra = {}) => {
    add(`${label}-l`, label, group, [-x, y], path.map(([px, py]) => [-px, py]), extra)
    add(`${label}-r`, label, group, [x, y], path, extra)
  }
  const kickTo = (type: Kick['type'], to: Spot, by: string, returner?: string): Setup => {
    const players = addLineUp([], men)
    const idOf = (key?: string) => (key ? players[keys.indexOf(key)]?.id : undefined)
    return { players, kick: { type, side, to: at(to), by: idOf(by), returner: idOf(returner) } }
  }

  if (name.startsWith('Kickoff') || name === 'Onside Kick') {
    const isOnside = name === 'Onside Kick'
    const isCorner = name.includes('Corner')
    const each = Math.floor((teamSize - 1) / 2)
    const extra = (teamSize - 1) % 2
    const lean = isCorner ? -4 : 0
    // Lanes are numbered from the outside in, on each side of the kicker.
    const lane = (way: -1 | 1, i: number, count: number) => {
      const x = way * (21 - (i * 17.5) / Math.max(1, count - 1))
      if (isOnside && way === 1) return { from: [3 + (count - 1 - i) * 3.4, -1.5 - (i % 2)] as Spot, to: [7 + (count - 1 - i) * 2.4, 11] as Spot }
      return { from: [x, -6] as Spot, to: (isOnside ? [x * 0.7, 8] : [x * 0.82 + lean, 24]) as Spot }
    }
    for (const way of [-1, 1] as const) {
      const count = each + (way === 1 ? extra : 0)
      for (let i = 0; i < count; i++) {
        const { from, to } = lane(way, i, count)
        add(`lane${way}${i}`, `${way < 0 ? 'L' : 'R'}${i + 1}`, 'WR', from, [to], { wait: isOnside && way === 1 ? 1.4 : 0.5 })
      }
    }
    add('kicker', 'K', 'RB', [0, -9], [[0, 1], [0, isOnside ? 4 : 10]])
    if (isOnside) {
      const front = teamSize - 4
      for (let i = 0; i < front; i++) add(`front${i}`, `${i + 1}`, 'LB', [-9 + (i * 24) / (front - 1), 10.5 + (i % 2) * 2])
      both('H', 'DB', [7, 19], [[7, 14]])
      add('deep', 'S', 'DB', [9, 25], [[8, 17]])
      add('returner', 'KR', 'DB', [0, 37])
      return kickTo('onside', [9, 10.5], 'kicker')
    }
    const isRight = name.includes('Right')
    // The wedge: everyone comes together in front of the returner.
    const isWedge = name === 'Kickoff Return, Middle'
    const front = small ? 3 : 5
    for (let i = 0; i < front; i++) {
      const x = -14 + (i * 28) / (front - 1)
      add(`front${i}`, `${i + 1}`, 'LB', [x, 11], [isRight ? [x * 0.4 + 7, 22] : isWedge ? [x * 0.28, 25] : [x * 0.5, 23]])
    }
    const second = teamSize - front - 2
    for (let i = 0; i < second; i++) {
      const x = second === 1 ? 0 : -9 + (i * 18) / (second - 1)
      add(`second${i}`, `${front + i + 1}`, 'DB', [x, 24], [isRight ? [x * 0.4 + 8, 29] : isWedge ? [x * 0.3, 28.5] : [x * 0.4, 29]])
    }
    add('lead', 'U', 'DB', [isRight ? 5 : 2.5, 31.5], [[isRight ? 7 : 1, 30]])
    const land: Spot = isCorner ? [-17, 35] : isRight ? [-4, 36] : [0, 36]
    add('returner', 'KR', 'DB', [land[0] * 0.6, 37.5],
      isRight ? [[-5, 32], [9, 28], [15, 18], [16, -10]] : isCorner ? [[-15, 28], [-13, 15], [-12, -10]] : [[0, 30], [2, 20], [3, -10]])
    return kickTo('kickoff', land, 'kicker', 'returner')
  }

  // The line everyone kicks or fakes from.
  const pairs = teamSize === 11 ? 2 : teamSize >= 8 ? 1 : 0
  const line = (isPunt: boolean) => {
    add('snapper', isPunt || teamSize > 6 ? 'LS' : 'C', 'OL', [0, -1])
    for (let i = 1; i <= pairs; i++) both(i === 1 ? 'G' : 'T', 'OL', [i * (isPunt ? 2.1 : 1.9), -1])
  }
  const end = pairs * 2

  if (name.includes('Punt')) {
    const isFake = name.startsWith('Fake')
    const isRun = name === 'Fake Punt Run'
    line(true)
    both('W', 'TE', [end + 2.4, -1.8], [], block)
    if (teamSize >= 9) add('protector', 'PP', 'RB', [2, -6.5], isRun ? [[5, -3], [8, 14]] : [], isRun ? { carries: true, speed: 'fast' } : block)
    both('GN', 'WR', [20, -1], isFake && !isRun ? [[20, 9], [18, 7.5]] : [[18, 10], [15, 30]], isFake && !isRun ? {} : { speed: 'fast' })
    add('punter', 'P', 'QB', [0, -14], isRun && small ? [[3, -9], [6, 0], [8, 14]] : isFake ? [[1, -12.5]] : [[0, -13]], isRun && small ? { carries: true, speed: 'fast' } : {})
    if (isFake && !isRun) men[keys.indexOf('GN-r')].target = true

    const isBlock = name === 'Punt Block'
    const across = end + (isBlock ? 3.2 : 2.5)
    const isWall = name === 'Punt Return, Left'
    // A block sends everyone but the two on the gunners, which is one more than can be blocked. A
    // return only sends enough to make sure it's kicked.
    const sent = isBlock ? teamSize - 2 : isRun ? Math.max(2, teamSize - 7) : Math.max(2, teamSize - 5)
    for (let i = 0; i < sent; i++) add(`rush${i}`, i === 0 || i === sent - 1 ? 'E' : 'T', 'DL', [sent === 1 ? 0 : -across + (i * across * 2) / (sent - 1), 1], [], rush)
    both('J', 'DB', [20, 3], isFake ? [[20, 20]] : [[18.5, 14], [16, 28]], { speed: 'normal' })
    const backs = isBlock ? 0 : teamSize - sent - 3
    for (let i = 0; i < backs; i++) add(`back${i}`, 'MW'[i % 2], 'LB', [backs === 1 ? 0 : -6 + (i * 12) / (backs - 1), isRun ? 9 : 5], [isWall ? [-12 - i * 3, 22] : [backs === 1 ? 0 : -6 + (i * 12) / (backs - 1), 20]], { wait: 0.8 })
    const land: Spot = name.includes('Corner') ? [19, 35] : [0, 35]
    if (!isBlock) add('returner', 'PR', 'DB', [land[0] * 0.5, 36], name.includes('Corner') ? [] : isWall ? [[-3, 33], [-14, 27], [-18, 16], [-18, -10]] : [[2, 28], [4, 15], [4, -10]])
    if (isFake) return { players: addLineUp([], men) }
    return kickTo('punt', land, 'punter', isBlock ? undefined : 'returner')
  }

  const isFake = name.startsWith('Fake')
  line(false)
  const slip: Spot[] = [[end + 6, 4], [end + 12, 8]]
  const ends = Math.min(2, teamSize - pairs * 2 - 3)
  if (ends > 0) add('end-r', 'Y', 'TE', [end + 1.9, -1], isFake ? slip : [], isFake ? { target: true } : block)
  if (ends > 1) add('end-l', 'U', 'TE', [-end - 1.9, -1], [], block)
  const wings = teamSize - pairs * 2 - 3 - ends
  if (wings > 0) add('wing-r', 'W', 'RB', [end + 3.4, -2.4], [], block)
  if (wings > 1) add('wing-l', 'W', 'RB', [-end - 3.4, -2.4], [], block)
  add('holder', 'H', 'QB', [0, -7], isFake ? [[2, -7.5], [5, -7]] : [])
  add('kicker', 'K', 'RB', [-2, -9.5], isFake ? [[3, -8]] : [[-0.4, -7.4]], isFake ? block : { wait: 0.8, speed: 'fast' })
  const isBlock = name === 'Field Goal Block'
  const back = isBlock ? 1 : teamSize > 8 ? 3 : 2
  const sent = teamSize - back
  const wide = isBlock ? end + 3.4 : end + 3
  for (let i = 0; i < sent; i++) add(`rush${i}`, i === 0 || i === sent - 1 ? 'E' : 'T', 'DL', [-wide + (i * wide * 2) / (sent - 1), 1], [], rush)
  for (let i = 0; i < back; i++) add(`back${i}`, ['FS', 'M', 'SS'][i], back === 1 || i === 1 ? 'LB' : 'DB', back === 1 ? [0, 5] : i === 1 ? [0, 5] : [i === 0 ? -8 : 8, 8])
  if (isFake) return { players: addLineUp([], men) }
  return kickTo('field-goal', [0, 39], 'kicker')
}

export function specialDraft(special: Special, kind: SpecialKind, id: string): Draft {
  const { teamSize, fieldWidth, format } = kind
  return { ...newDraft(id, { playersPerSide: teamSize, fieldWidth, format, firstDown: 10 }, 'special-teams'), name: special.name, description: special.how, ...setUp(special, kind) }
}
