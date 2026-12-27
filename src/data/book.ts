import type { Play, PlayKind, Side } from '../types/play'
import { plays } from './plays'

export type Section = { id: string; title: string; side: Side; plays: Play[] }

const KINDS: { kind: PlayKind; title: string; side: Side }[] = [
  { kind: 'run', title: 'Runs', side: 'offense' },
  { kind: 'play-action', title: 'Play Action', side: 'offense' },
  { kind: 'pass', title: 'Passes', side: 'offense' },
  { kind: 'blitz', title: 'Blitzes', side: 'defense' },
  { kind: 'front', title: 'Fronts', side: 'defense' },
  { kind: 'coverage', title: 'Coverages', side: 'defense' },
]

export type Page = { play: Play; section: Section; number: number }

// The playbook in order. A coach's own plays go at the back, so adding one
// doesn't change the other page numbers.
export function bookOf(ownPlays: Play[]): { sections: Section[]; pages: Page[] } {
  const own = (side: Side): Section => ({
    id: `my-${side}`,
    title: 'My Plays',
    side,
    plays: ownPlays.filter((play) => play.category === side),
  })
  const sections = [
    ...KINDS.map(({ kind, title, side }) => ({
      id: kind,
      title,
      side,
      plays: plays.filter((play) => play.kind === kind),
    })),
    own('offense'),
    own('defense'),
  ].filter((section) => section.plays.length > 0)
  const pages = sections
    .flatMap((section) => section.plays.map((play) => ({ play, section })))
    .map((page, i) => ({ ...page, number: i + 1 }))
  return { sections, pages }
}
