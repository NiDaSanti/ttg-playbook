import type { DrillKind, RepResult } from '../types/rep'

export type RepTally = { tries: number; right: number; seconds?: number }

// The average time counts right answers only, so fast guesses don't look good.
export function tallyReps(reps: RepResult[]): RepTally {
  const right = reps.filter((rep) => rep.isRight)
  const times = right.flatMap(({ seconds }) => seconds ?? [])
  return {
    tries: reps.length,
    right: right.length,
    seconds: times.length > 0 ? times.reduce((sum, time) => sum + time, 0) / times.length : undefined,
  }
}

const ENOUGH = 3

export type Miss = { kind: DrillKind; name: string; tries: number; missed: number }

// What to work on: the looks missed most, once there are enough tries to mean something.
// Quarterbacks and receivers read the defense, and linebackers read the offense.
export function toughest(reps: RepResult[]): Miss[] {
  const looks = new Map<string, Miss>()
  for (const { kind, isRight, offenseId, offenseName, defenseId, defenseName } of reps) {
    const [id, name] = kind === 'run-pass' ? [offenseId, offenseName] : [defenseId, defenseName]
    const look = looks.get(`${kind} ${id}`) ?? { kind, name, tries: 0, missed: 0 }
    looks.set(`${kind} ${id}`, { ...look, name, tries: look.tries + 1, missed: look.missed + (isRight ? 0 : 1) })
  }
  return [...looks.values()]
    .filter(({ tries, missed }) => tries >= ENOUGH && missed > 0)
    .sort((a, b) => b.missed / b.tries - a.missed / a.tries || b.missed - a.missed)
}
