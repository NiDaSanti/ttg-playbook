import { FIELD_WIDTH } from '../engine/coords'
import type { LinedUp } from '../engine/draft'
import { FORMATIONS, type Formation } from './formations'

// More defenses, each one a new job from a lineup in formations.ts. They look the same
// before the snap and play differently after it.
type Call = {
  name: string
  // The lineup it starts from.
  from: string
  // Who else rushes, and which rushers cover instead, by label.
  blitz?: string[]
  drop?: string[]
  cover: 'man' | 'zone'
  // How many stay back to stop long passes.
  deep: number
  // Cornerbacks right up on their receivers.
  press?: boolean
}

export const CALLS: Record<string, Call[]> = {
  'flag-5': [
    { name: 'Corner Blitz', from: '3-1 Zone, Rush 1', blitz: ['C'], cover: 'man', deep: 1 },
    { name: 'Linebacker Blitz', from: '3-1 Zone, Rush 1', blitz: ['M'], cover: 'man', deep: 1 },
    { name: 'Safety Blitz', from: 'Man, Rush 1', blitz: ['FS'], drop: ['R'], cover: 'man', deep: 0 },
    { name: '1-3 Zone, Rush 1', from: '3-1 Zone, Rush 1', cover: 'zone', deep: 3 },
    { name: '2-3 Zone, No Rush', from: 'Man, No Rush', cover: 'zone', deep: 3 },
    { name: '4-1 Zone, No Rush', from: 'Man, No Rush', cover: 'zone', deep: 1 },
    { name: 'Press Man, Rush 1', from: 'Man, Rush 1', cover: 'man', deep: 1, press: true },
    { name: 'Two Deep Man, Rush 1', from: '2-2 Zone, Rush 1', cover: 'man', deep: 2 },
  ],
  'flag-7': [
    { name: 'Corner Blitz, One Deep', from: 'Cover 3', blitz: ['C'], cover: 'man', deep: 1 },
    { name: 'Linebacker Blitz, Cover 2', from: 'Cover 2', blitz: ['M'], cover: 'zone', deep: 2 },
    { name: 'Zone Blitz, Cover 3', from: 'Cover 3', blitz: ['M'], cover: 'zone', deep: 3 },
    { name: 'Safety Blitz, All Man', from: 'Cover 2', blitz: ['SS'], cover: 'man', deep: 0 },
    { name: 'Two Deep Man, Rush 1', from: 'Cover 2', cover: 'man', deep: 2 },
    { name: 'Press Man, Rush 1', from: 'Man, Rush 1', cover: 'man', deep: 1, press: true },
    { name: 'Cover 3, No Rush', from: 'Cover 3', drop: ['R'], cover: 'zone', deep: 3 },
    { name: 'Cover 4, No Rush', from: 'Cover 4, Rush 1', drop: ['R'], cover: 'zone', deep: 4 },
  ],
  passing: [
    { name: 'All Man, Nobody Deep', from: 'Man, One Deep', cover: 'man', deep: 0 },
    { name: 'Press Man, One Deep', from: 'Man, One Deep', cover: 'man', deep: 1, press: true },
    { name: 'Press Man, Two Deep', from: 'Man, Two Deep', cover: 'man', deep: 2, press: true },
    { name: 'Six Under, One Deep', from: 'Drop 7, Cover 3', cover: 'zone', deep: 1 },
    { name: 'Prevent, Five Deep', from: 'Drop 7, Cover 3', cover: 'zone', deep: 5 },
    { name: 'Show 2, Play 4', from: 'Drop 7, Cover 2', cover: 'zone', deep: 4 },
    { name: 'Show Man, Play Cover 3', from: 'Man, One Deep', cover: 'zone', deep: 3 },
    { name: 'Show Cover 3, Play Man', from: 'Drop 7, Cover 3', cover: 'man', deep: 1 },
  ],
  six: [
    { name: '2-2-2 All Man', from: '2-2-2 Zone', cover: 'man', deep: 0 },
    { name: '3-2 Man', from: '3-2 Zone', cover: 'man', deep: 1 },
    { name: '2-1-3 Zone', from: '2-3-1 Zone', cover: 'zone', deep: 3 },
    { name: '3-1-2 Zone', from: '3-3 Man', cover: 'zone', deep: 2 },
    { name: 'Corner Blitz', from: '2-3-1 Zone', blitz: ['C'], cover: 'man', deep: 1 },
    { name: 'Mike Blitz', from: '2-3-1 Zone', blitz: ['M'], cover: 'zone', deep: 1 },
    { name: 'Safety Blitz', from: '2-3-1 Zone', blitz: ['FS'], cover: 'man', deep: 0 },
    { name: '2-3 Press Man', from: '2-3 Man', cover: 'man', deep: 1, press: true },
  ],
  eight: [
    { name: '3-2 Press Man', from: '3-2 Man', cover: 'man', deep: 1, press: true },
    { name: '3-2 Will Blitz', from: '3-2 Cover 3', blitz: ['W'], cover: 'zone', deep: 3 },
    { name: '3-2 Corner Blitz', from: '3-2 Cover 3', blitz: ['C'], cover: 'man', deep: 1 },
    { name: '3-3 Mike Blitz', from: '3-3 Cover 2', blitz: ['M'], cover: 'zone', deep: 2 },
    { name: '3-3 Safety Blitz', from: '3-3 Cover 2', blitz: ['SS'], cover: 'man', deep: 0 },
    { name: '3-3 2-Man', from: '3-3 Cover 2', cover: 'man', deep: 2 },
    { name: '4-2 All Man', from: '4-2 Cover 2', cover: 'man', deep: 0 },
    { name: '4-2 Prevent', from: '4-2 Cover 2', cover: 'zone', deep: 4 },
  ],
  nine: [
    { name: '3-3 Press Man', from: '3-3 Man', cover: 'man', deep: 1, press: true },
    { name: '3-3 Mike Blitz', from: '3-3 Cover 3', blitz: ['M'], cover: 'zone', deep: 3 },
    { name: '3-3 Corner Blitz', from: '3-3 Cover 3', blitz: ['C'], cover: 'man', deep: 1 },
    { name: '4-3 2-Man', from: '4-3 Cover 2', cover: 'man', deep: 2 },
    { name: '4-3 Will Blitz', from: '4-3 Cover 2', blitz: ['W'], cover: 'zone', deep: 2 },
    { name: '4-3 All Man', from: '4-3 Cover 2', cover: 'man', deep: 0 },
    { name: '3-2 2-Man', from: '3-2 Cover 4', cover: 'man', deep: 2 },
    { name: '5-2 Cover 2', from: '5-2 Goal Line', cover: 'zone', deep: 2 },
  ],
  arena: [
    { name: 'Mac Blitz', from: '3-2 Cover 3', blitz: ['M'], cover: 'zone', deep: 3 },
    { name: 'Corner Blitz', from: '3-2 Cover 3', blitz: ['C'], cover: 'man', deep: 1 },
    { name: 'Safety Blitz', from: '3-2 Man', blitz: ['FS'], cover: 'man', deep: 0 },
    { name: 'Press, All Man', from: 'Press 2-Man', cover: 'man', deep: 0, press: true },
    { name: 'Press, One Deep', from: '3-2 Man', cover: 'man', deep: 1, press: true },
    { name: '3-1 Cover 2', from: '3-1 Cover 4', cover: 'zone', deep: 2 },
    { name: '3-1 2-Man', from: '3-1 Cover 4', cover: 'man', deep: 2 },
    { name: 'Jack Drop, Cover 3', from: 'Jack Blitz', drop: ['J'], cover: 'zone', deep: 3 },
  ],
  school: [
    { name: '4-4 Man', from: '4-4 Cover 3', cover: 'man', deep: 1 },
    { name: '4-4 All Man', from: '4-4 Cover 3', cover: 'man', deep: 0 },
    { name: '4-4 Will Blitz', from: '4-4 Cover 3', blitz: ['W'], cover: 'zone', deep: 3 },
    { name: '4-4 Mike Blitz', from: '4-4 Cover 3', blitz: ['M'], cover: 'man', deep: 1 },
    { name: '5-2 Man', from: '5-2 Cover 3', cover: 'man', deep: 1 },
    { name: '5-2 Safety Blitz', from: '5-2 Cover 3', blitz: ['SS'], cover: 'man', deep: 1 },
    { name: '5-2 End Drop', from: '5-2 Cover 3', drop: ['E'], cover: 'zone', deep: 3 },
    { name: '6-2 Zone', from: '6-2 Goal Line', cover: 'zone', deep: 2 },
  ],
  college: [
    { name: '3-3-5 Man', from: '3-3-5 Cover 3', cover: 'man', deep: 1 },
    { name: '3-3-5 Mike Blitz', from: '3-3-5 Cover 3', blitz: ['M'], cover: 'zone', deep: 3 },
    { name: '3-3-5 Nickel Blitz', from: '3-3-5 Cover 3', blitz: ['N'], cover: 'man', deep: 1 },
    { name: '3-3-5 Double Blitz', from: '3-3-5 Cover 3', blitz: ['W', 'S'], cover: 'man', deep: 1 },
    { name: '3-4 All-Out Blitz', from: '3-4 Cover 3', blitz: ['S', 'M'], cover: 'man', deep: 0 },
    { name: 'Nickel 2-Man', from: 'Nickel Cover 2', cover: 'man', deep: 2 },
    { name: 'Nickel Cover 4', from: 'Nickel Cover 2', cover: 'zone', deep: 4 },
    { name: 'Nickel Corner Blitz', from: 'Nickel Cover 2', blitz: ['C'], cover: 'man', deep: 2 },
  ],
  pro: [
    { name: 'Dime Cover 2', from: 'Dime Man', cover: 'zone', deep: 2 },
    { name: 'Dime Blitz', from: 'Dime Man', blitz: ['D'], cover: 'man', deep: 2 },
    { name: 'Dime Double Blitz', from: 'Dime Man', blitz: ['N', 'D'], cover: 'man', deep: 0 },
    { name: 'Nickel Press Man', from: 'Nickel Blitz', drop: ['W'], cover: 'man', deep: 1, press: true },
    { name: '46 Bear Zone', from: '46 Bear', cover: 'zone', deep: 3 },
    { name: '46 Bear Blitz', from: '46 Bear', blitz: ['S'], cover: 'man', deep: 1 },
    { name: '4-3 Will Blitz', from: '4-3 Cover 3', blitz: ['W'], cover: 'zone', deep: 3 },
    { name: '3-4 Press Man', from: '3-4 Man', cover: 'man', deep: 1, press: true },
  ],
}

const MIDDLE = FIELD_WIDTH / 2
const RUSH_LINE = 7
// Yards the zones spread across, on a full field.
const SPREAD = 46
const across = (i: number, count: number) => MIDDLE + ((i + 0.5) / count - 0.5) * SPREAD

// Takes named players out of a group, one for each label.
function take(players: LinedUp[], labels: string[], from: string): LinedUp[] {
  const left = [...players]
  return labels.map((label) => {
    const at = left.findIndex((player) => player.label === label)
    if (at === -1) throw new Error(`No ${label} to use in ${from}`)
    return left.splice(at, 1)[0]
  })
}

// Works out everyone's job, so a call only has to say what's different about it.
export function callToFormation(call: Call, teamSize: number, format?: string): Formation {
  const { name, from, blitz = [], drop = [], cover, deep, press } = call
  const base = FORMATIONS.find(
    (option) =>
      option.side === 'defense' && option.teamSize === teamSize && option.name === from &&
      (!option.only || option.only === format) && option.not !== format,
  )
  if (!base) throw new Error(`No ${from} lineup for ${name}`)
  const rushers = base.players.filter(({ job }) => job === 'rush')
  const others = base.players.filter(({ job }) => job !== 'rush')
  const dropped = take(rushers, drop, from)
  const rushing = [...rushers.filter((player) => !dropped.includes(player)), ...take(others, blitz, from)]
  const covering = base.players.filter((player) => !rushing.includes(player))
  // The deepest go deep. Between two at the same depth, it's the one nearer the sideline.
  const byDepth = [...covering].sort(
    (a, b) => b.start.y - a.start.y || Math.abs(b.start.x - MIDDLE) - Math.abs(a.start.x - MIDDLE),
  )
  const fromLeft = (players: LinedUp[]) => [...players].sort((a, b) => a.start.x - b.start.x)
  const back = fromLeft(byDepth.slice(0, deep))
  const under = fromLeft(byDepth.slice(deep))
  return {
    name,
    side: 'defense',
    teamSize,
    players: base.players.map((player): LinedUp => {
      if (rushing.includes(player)) {
        // Flag's rushers all start behind the rush line.
        const start = format === 'flag-5' || format === 'flag-7' ? { x: player.start.x, y: Math.max(RUSH_LINE, player.start.y) } : player.start
        return { ...player, start, job: 'rush', zone: undefined }
      }
      const isBack = back.includes(player)
      if (cover === 'man' && !isBack) {
        const start = press && player.label === 'C' ? { x: player.start.x, y: 2 } : player.start
        return { ...player, start, job: 'man', zone: undefined }
      }
      const layer = isBack ? back : under
      return { ...player, job: 'zone', zone: { x: across(layer.indexOf(player), layer.length), y: isBack ? 14.5 : 6 } }
    }),
  }
}
