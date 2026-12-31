import type { Play, Side } from '../types/play'
import type { Down, Result } from '../types/result'
import type { Calls, Sheet, SheetSection } from '../types/sheet'
import { situationNames } from './facts'
import { situationOf, suggest } from './results'

// The coach's own call sheet: a few plays for each situation, each with a number to call it by.

export const NO_CALLS: Calls = { numbers: {}, sections: {} }
export const newSheet = (id: string): Sheet => ({ id, offense: NO_CALLS, defense: NO_CALLS })

export type SectionInfo = { section: SheetSection; title: string; about: string; size: number }

// A defense doesn't get to script its first plays.
export function sectionsFor(side: Side, firstDown: number): SectionInfo[] {
  const names = situationNames(firstDown)
  return [
    ...(side === 'offense' ? [{ section: 'openers' as const, title: 'Openers', about: 'Your first plays, in order', size: 6 }] : []),
    { section: 'first', title: names.first, about: 'Stay on schedule', size: 5 },
    { section: 'short', title: names.short, about: 'A yard or two', size: 4 },
    { section: 'medium', title: names.medium, about: 'Move the chains', size: 4 },
    { section: 'long', title: names.long, about: 'All of it at once', size: 4 },
    { section: 'red-zone', title: names['red-zone'], about: 'Close to the goal', size: 4 },
    { section: 'must', title: 'Must have it', about: 'The ones you trust most', size: 3 },
  ]
}

const isEmpty = ({ sections }: Calls) => Object.values(sections).every((ids) => ids.length === 0)
export const hasCalls = (sheet: Sheet | undefined, side: Side) => sheet !== undefined && !isEmpty(sheet[side])

// The part of the sheet for this down.
export const sectionAt = (now: Down, firstDown: number): SheetSection => situationOf(now, firstDown)

export function addCall({ numbers, sections }: Calls, section: SheetSection, id: string): Calls {
  const ids = sections[section] ?? []
  if (ids.includes(id)) return { numbers, sections }
  // Not one that was given up, which may still be on a wristband as another play.
  const next = Math.max(0, ...Object.values(numbers)) + 1
  return { numbers: { ...numbers, [id]: numbers[id] ?? next }, sections: { ...sections, [section]: [...ids, id] } }
}

// The play loses its number once it isn't anywhere on the sheet.
export function removeCall({ numbers, sections }: Calls, section: SheetSection, id: string): Calls {
  const left = { ...sections, [section]: (sections[section] ?? []).filter((other) => other !== id) }
  if (Object.values(left).some((ids) => ids.includes(id))) return { numbers, sections: left }
  const kept = { ...numbers }
  delete kept[id]
  return { numbers: kept, sections: left }
}

// Up is -1 and down is 1.
export function moveCall(calls: Calls, section: SheetSection, id: string, by: -1 | 1): Calls {
  const ids = [...(calls.sections[section] ?? [])]
  const from = ids.indexOf(id)
  const to = from + by
  if (from < 0 || to < 0 || to >= ids.length) return calls
  ;[ids[from], ids[to]] = [ids[to], ids[from]]
  return { ...calls, sections: { ...calls.sections, [section]: ids } }
}

// Without plays that were deleted, and their numbers.
export function withoutMissing(calls: Calls, plays: Play[]): Calls {
  const known = new Set(plays.map(({ id }) => id))
  const missing = Object.keys(calls.numbers).filter((id) => !known.has(id))
  if (missing.length === 0) return calls
  return missing.reduce(
    (left, id) => (Object.keys(left.sections) as SheetSection[]).reduce((rest, section) => removeCall(rest, section, id), left),
    calls,
  )
}

const downIn = (section: SheetSection, firstDown: number): Down => {
  const at = (down: number, distance: number, redZone = false): Down => ({ down, distance, redZone })
  if (section === 'short') return at(3, 1)
  if (section === 'medium') return at(3, Math.round(firstDown / 2))
  if (section === 'long') return at(3, firstDown)
  if (section === 'red-zone') return at(1, firstDown, true)
  if (section === 'must') return at(4, Math.round(firstDown / 2))
  return at(1, firstDown)
}

// Being right for the situation counts most. A play the coach drew without saying when to call
// it could be either.
const SUITS = 1
const MIGHT_SUIT = 0.8
// How much it counts that a coach starred a play or drew it, next to a chance from 0 to 1.
const STARRED = 0.3
const OWN = 0.2
// And how much a section doesn't want the same thing twice.
const SAME_KIND = 0.06
const SAME_IDEA = 0.2
const SAME_PLAY = 0.12

type Fill = { plays: Play[]; side: Side; starred: string[]; own: string[]; results: Result[]; firstDown: number }

// Fills the sections that have nothing in them, and leaves the coach's own picks alone. It goes by
// what a play is good for, what has worked, and what the coach starred or drew.
export function fillCalls(calls: Calls, { plays, side, starred, own, results, firstDown }: Fill): Calls {
  const mine = plays.filter(({ category }) => category === side)
  // "Trips Flood" and "Bunch Flood" are the same idea.
  const ideaOf = ({ name }: Play) => name.split(' ').slice(-2).join(' ')
  const byId = new Map(mine.map((play) => [play.id, play]))
  let filled = calls
  for (const { section, size } of sectionsFor(side, firstDown)) {
    if ((calls.sections[section] ?? []).length > 0) continue
    const down = downIn(section, firstDown)
    const situation = situationOf(down, firstDown)
    const ranked = suggest(mine, down, undefined, results, firstDown)
    for (let i = 0; i < size; i++) {
      const here = (filled.sections[section] ?? []).flatMap((id) => byId.get(id) ?? [])
      const elsewhere = (id: string) => Object.values(filled.sections).filter((ids) => ids.includes(id)).length
      const score = ({ play, chance }: (typeof ranked)[number]) =>
        chance +
        (!play.goodOn ? MIGHT_SUIT : play.goodOn.includes(situation) ? SUITS : 0) +
        (starred.includes(play.id) ? STARRED : 0) +
        (own.includes(play.id) ? OWN : 0) -
        SAME_KIND * here.filter(({ kind }) => kind === play.kind).length -
        SAME_IDEA * here.filter((other) => ideaOf(other) === ideaOf(play)).length -
        SAME_PLAY * elsewhere(play.id)
      const [best] = ranked
        .filter(({ play }) => !here.includes(play))
        .map((option) => ({ id: option.play.id, score: score(option) }))
        .sort((a, b) => b.score - a.score)
      if (!best) break
      filled = addCall(filled, section, best.id)
    }
  }
  return filled
}
