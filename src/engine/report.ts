import type { Group } from '../types/play'
import type { DrillKind, RepResult } from '../types/rep'
import { CHOICES, DRILLS_ON, isGroupOf, type Who } from './drill'
import { tallyReps } from './repStats'

// How one player is doing, at what their position has to do.

// What each position has to know and read.
const DRILLS_FOR: Record<Group, DrillKind[]> = {
  QB: ['job', 'open', 'man-zone', 'blitz'],
  RB: ['job', 'blitz'],
  WR: ['job', 'man-zone'],
  TE: ['job', 'man-zone', 'blitz'],
  OL: ['job', 'blitz'],
  DL: ['job', 'run-way', 'run-pass'],
  LB: ['job', 'run-pass', 'run-way'],
  DB: ['job', 'route', 'run-pass'],
}

export const drillsFor = (who: Who): DrillKind[] => (who === 'offense' || who === 'defense' ? ['job', ...DRILLS_ON[who]] : DRILLS_FOR[who])

// Only the last few count, so a slow start doesn't hold anyone back.
const COUNTED = 20
// Fewer than this says more about luck than about the player.
export const ENOUGH = 8
// How much better than guessing, from 0 to 1.
const STRONG = 0.75
const COMING = 0.4
// How often a guess is right, for reps that don't say how many answers there were. For open
// receivers it's measured: any receiver, thrown to at any time.
const GUESS: Record<DrillKind, number> = { job: 1 / 3, open: 0.27, 'man-zone': 1 / 2, blitz: 1 / 4, 'run-pass': 1 / 2, 'run-way': 1 / 3, route: 1 / 3 }

export type Level = 'strong' | 'coming' | 'work'
export type Mistake = { text: string; times: number }
export type Skill = {
  kind: DrillKind
  // Out of the last few. None of the rest is here until there's enough to go on.
  tries: number
  right: number
  level?: Level
  score?: number
  // To decide, now and in the reps before those.
  seconds?: number
  secondsBefore?: number
  // What went wrong more than once.
  mistakes: Mistake[]
}

// Half right is good with five answers and nothing with two, so guessing is taken off.
function scoreOf(reps: RepResult[]): number {
  const right = reps.filter(({ isRight }) => isRight).length / reps.length
  const guess = reps.reduce((sum, { kind, choices }) => sum + (choices ? 1 / choices : GUESS[kind]), 0) / reps.length
  return Math.min(1, Math.max(0, (right - guess) / (1 - guess)))
}

const nameOf = (kind: DrillKind, value: string) => (CHOICES[kind]?.find((choice) => choice.value === value)?.name ?? value).toLowerCase()

function mistakeOf({ kind, seconds, question, said, answer }: RepResult): string | undefined {
  if (kind === 'job') return question && said && answer ? `${question} Said “${said}”, it was “${answer}”` : undefined
  if (seconds === undefined) return kind === 'open' ? 'Held the ball too long' : 'Ran out of time'
  if (kind === 'open') return 'Threw to someone who was covered'
  return said && answer ? `Called ${nameOf(kind, said)}, it was ${nameOf(kind, answer)}` : undefined
}

function mistakesIn(reps: RepResult[]): Mistake[] {
  const times = new Map<string, number>()
  for (const text of reps.filter(({ isRight }) => !isRight).flatMap((rep) => mistakeOf(rep) ?? [])) times.set(text, (times.get(text) ?? 0) + 1)
  return [...times].filter(([, count]) => count > 1).map(([text, count]) => ({ text, times: count })).sort((a, b) => b.times - a.times).slice(0, 2)
}

// Every skill this position needs, in the order they matter. Jobs at another position don't count.
export function skillsOf(reps: RepResult[], who: Who): Skill[] {
  return drillsFor(who).map((kind) => {
    const all = reps.filter((rep) => rep.kind === kind && (kind !== 'job' || (rep.group && isGroupOf(rep.group, who))))
    const last = all.slice(-COUNTED)
    const { tries, right, seconds } = tallyReps(last)
    if (tries < ENOUGH) return { kind, tries, right, mistakes: [] }
    const before = all.slice(-2 * COUNTED, -COUNTED)
    const score = scoreOf(last)
    return {
      kind, tries, right, score, seconds,
      level: score >= STRONG ? 'strong' : score >= COMING ? 'coming' : 'work',
      secondsBefore: before.length >= ENOUGH ? tallyReps(before).seconds : undefined,
      mistakes: mistakesIn(last),
    }
  })
}

// The one thing to do next: what's weak, then what hasn't been tried enough, then what's almost
// there. Nothing when it's all strong.
export function nextUp(skills: Skill[]): Skill | undefined {
  const weakest = (level: Level) => skills.filter((skill) => skill.level === level).sort((a, b) => a.score! - b.score!)[0]
  return weakest('work') ?? skills.find(({ level }) => !level) ?? weakest('coming')
}

// The drills for one player's set, in the order to try them. The weak ones come first more often,
// and the same one doesn't come twice in a row if there's another.
export function orderFor(skills: Skill[], last?: DrillKind, random = Math.random): DrillKind[] {
  return skills
    .map(({ kind, score }) => ({ kind, order: kind === last ? -1 : random() ** (1 / (1 + 3 * (1 - (score ?? 0.5)))) }))
    .sort((a, b) => b.order - a.order)
    .map(({ kind }) => kind)
}

const WEEK = 7 * 24 * 60 * 60 * 1000
export const thisWeek = (reps: RepResult[], now = Date.now()): number => reps.filter(({ at }) => now - Date.parse(at) < WEEK).length
