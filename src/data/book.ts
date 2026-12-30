import type { Category, Play, PlayKind } from '../types/play'
import { ELEVEN } from '../engine/league'
import { byFamily } from './families'
import { plays } from './plays'
import { startersFor } from './starters'

export type Section = { id: string; title: string; category: Category; plays: Play[] }

export const CATEGORIES: { category: Category; title: string }[] = [
  { category: 'offense', title: 'Offense' },
  { category: 'defense', title: 'Defense' },
  { category: 'special-teams', title: 'Special Teams' },
]

const KINDS: { kind: PlayKind; title: string; category: Category }[] = [
  { kind: 'run', title: 'Runs', category: 'offense' },
  { kind: 'play-action', title: 'Play Action', category: 'offense' },
  { kind: 'pass', title: 'Passes', category: 'offense' },
  { kind: 'blitz', title: 'Blitzes', category: 'defense' },
  { kind: 'front', title: 'Fronts', category: 'defense' },
  { kind: 'coverage', title: 'Coverages', category: 'defense' },
  { kind: 'kick', title: 'Kicking Game', category: 'special-teams' },
]

// A section of plays the coach drew.
export const isOwn = (section: Section) => section.id.startsWith('my-')

export type Page = { play: Play; section: Section; number: number }

// The plays a team of this size can run. Every kind of football comes with some.
export function playsFor(teamSize: number, ownPlays: Play[], format?: string): Play[] {
  const own = ownPlays.filter((play) => (play.teamSize ?? ELEVEN) === teamSize)
  return [...own, ...(teamSize === ELEVEN ? plays : []), ...startersFor(teamSize, format)]
}

// The playbook in order. A coach's own plays go at the back, so adding one
// doesn't change the other page numbers.
export function bookOf(
  ownPlays: Play[],
  teamSize = ELEVEN,
  format?: string,
): { sections: Section[]; pages: Page[] } {
  const all = playsFor(teamSize, ownPlays, format)
  const own = (category: Category, title: string): Section => ({
    id: `my-${category}`,
    title,
    category,
    plays: all.filter((play) => !play.kind && play.category === category),
  })
  const sections = [
    ...KINDS.map(({ kind, title, category }) => ({
      id: kind,
      title,
      category,
      plays: all.filter((play) => play.kind === kind).sort(byFamily),
    })),
    own('offense', 'My Offense'),
    own('defense', 'My Defense'),
    own('special-teams', 'My Special Teams'),
  ].filter((section) => section.plays.length > 0)
  const pages = sections
    .flatMap((section) => section.plays.map((play) => ({ play, section })))
    .map((page, i) => ({ ...page, number: i + 1 }))
  return { sections, pages }
}
