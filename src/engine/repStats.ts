import type { Group } from '../types/play'
import type { DrillKind, RepResult } from '../types/rep'
import { GROUPS_ON, sideOfDrill } from './drill'

export type RepTally = { tries: number; right: number; seconds?: number }

// The average time counts right answers at full speed only, so fast guesses don't look good.
export function tallyReps(reps: RepResult[]): RepTally {
  const right = reps.filter((rep) => rep.isRight)
  const times = right.flatMap(({ seconds, isSlow }) => (isSlow ? [] : (seconds ?? [])))
  return {
    tries: reps.length,
    right: right.length,
    seconds: times.length > 0 ? times.reduce((sum, time) => sum + time, 0) / times.length : undefined,
  }
}

// The play someone had to know or read. Defenders read the offense, the offense reads the
// defense, and everyone has to know their own.
function lookOf({ kind, group, offenseId, offenseName, defenseId, defenseName }: RepResult): { id: string; name: string } {
  const isOffense = kind === 'job' ? !(group && GROUPS_ON.defense.includes(group)) : sideOfDrill(kind) === 'defense'
  return isOffense ? { id: offenseId, name: offenseName } : { id: defenseId, name: defenseName }
}

// Old mistakes stop counting, and this many right in a row clears one.
const RECENT = 5
const CLEARED = 2

export type Miss = { kind: DrillKind; group?: Group; id: string; name: string; tries: number; missed: number }

// What to work on, with what's missed most first.
export function toughest(reps: RepResult[]): Miss[] {
  const looks = new Map<string, Miss & { answers: boolean[] }>()
  for (const rep of reps) {
    const { kind, group, isRight } = rep
    const { id, name } = lookOf(rep)
    const key = `${kind} ${group ?? ''} ${id}`
    const answers = [...(looks.get(key)?.answers ?? []), isRight].slice(-RECENT)
    looks.set(key, { kind, group, id, name, answers, tries: answers.length, missed: answers.filter((right) => !right).length })
  }
  return [...looks.values()]
    .filter(({ missed, answers }) => missed > 0 && answers.slice(-CLEARED).filter(Boolean).length < CLEARED)
    .sort((a, b) => b.missed - a.missed || b.missed / b.tries - a.missed / a.tries)
    .map(({ kind, group, id, name, tries, missed }) => ({ kind, group, id, name, tries, missed }))
}

const LATELY = 10

// The last few answers, oldest first, and how many of the few before those were right.
export function lately(reps: RepResult[]): { answers: boolean[]; right: number; before?: number } {
  const answers = reps.slice(-LATELY).map(({ isRight }) => isRight)
  const earlier = reps.slice(-2 * LATELY, -LATELY)
  return {
    answers,
    right: answers.filter(Boolean).length,
    before: earlier.length === LATELY ? earlier.filter(({ isRight }) => isRight).length : undefined,
  }
}

const dayOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).toDateString()

// How many reps today, and how many days in a row. Today isn't over, so not having
// practiced yet doesn't end it.
export function habitOf(reps: RepResult[], now = new Date()): { today: number; days: number } {
  const counts = new Map<string, number>()
  for (const { at } of reps) {
    const day = dayOf(new Date(at))
    counts.set(day, (counts.get(day) ?? 0) + 1)
  }
  const back = (days: number) => counts.get(dayOf(new Date(now.getFullYear(), now.getMonth(), now.getDate() - days))) ?? 0
  let days = 0
  for (let i = back(0) > 0 ? 0 : 1; back(i) > 0; i++) days++
  return { today: back(0), days }
}

export function longestRun(answers: boolean[]): number {
  let [best, run] = [0, 0]
  for (const isRight of answers) {
    run = isRight ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}
