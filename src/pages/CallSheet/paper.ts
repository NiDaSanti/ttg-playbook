import type { SectionInfo } from '../../engine/callSheet'
import { NOT_IN, positionsOn, wristJob } from '../../engine/wristband'
import type { PrintOptions } from '../../store/print'
import type { Play, Side } from '../../types/play'
import type { Calls } from '../../types/sheet'

// What goes on each page. SheetPrint draws it.

export type Paper = 'sheet' | 'wrist'
// One side of the ball, and what's on its sheet.
export type Half = { side: Side; calls: Calls; sections: SectionInfo[] }

// How many calls fit on one wristband card and can still be read.
const ON_CARD: Record<PrintOptions['size'], Record<PrintOptions['cards'], number>> = {
  adult: { names: 30, jobs: 20, pictures: 8 },
  youth: { names: 24, jobs: 16, pictures: 8 },
}
// Cards to a page.
const CARDS = 6
// Smaller than this is hard to read on a sideline.
export const READABLE = 8

export const titleOf = (side: Side) => (side === 'offense' ? 'Offense' : 'Defense')

export type Row = { number: number; play: Play; job?: string }
export type Card = { key: string; side: Side; title: string; rows: Row[]; label?: string }
export type Page = { key: string; half: Half; cards?: Card[] }

const split = <T,>(list: T[], size: number): T[][] => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size))

function cardsFor({ side, calls }: Half, plays: Play[], { cards, size }: PrintOptions, position?: string): Card[] {
  const rows = plays
    .filter(({ id }) => id in calls.numbers)
    .map((play): Row => ({ number: calls.numbers[play.id], play }))
    .sort((a, b) => a.number - b.number)
  const make = (title: string, some: Row[], label?: string) =>
    split(some, ON_CARD[size][cards]).map((part, i, all): Card => ({
      key: `${side} ${label} ${i}`,
      side,
      label,
      title: all.length > 1 ? `${title} ${i + 1} of ${all.length}` : title,
      rows: part,
    }))
  if (cards !== 'jobs') return make(titleOf(side), rows)
  const all = positionsOn(rows.map(({ play }) => play), side)
  const mine = all.filter(({ label }) => label === position)
  // Only the plays that have this position. The rest would be a long list of nothing.
  return (mine.length > 0 ? mine : all).flatMap(({ label, name }) =>
    make(name, rows.map((row) => ({ ...row, job: wristJob(label, row.play) })).filter(({ job }) => job !== NOT_IN), label),
  )
}

// Every page that will come out of the printer, in order.
export function pagesOf(paper: Paper, halves: Half[], plays: Play[], options: PrintOptions, position?: string): Page[] {
  const wanted = options.both ? halves : halves.slice(0, 1)
  if (paper === 'sheet') return wanted.map((half) => ({ key: half.side, half }))
  // Each side starts its own page, so nobody cuts out the wrong one.
  return wanted.flatMap((half) => {
    const cards = cardsFor(half, plays, options, position)
    if (cards.length === 0) return []
    // Fills the page with copies, always in whole sets.
    const copies = Math.max(1, Math.floor(CARDS / cards.length))
    const all = Array.from({ length: copies }, (_, copy) => cards.map((card) => ({ ...card, key: `${copy} ${card.key}` }))).flat()
    return split(all, CARDS).map((some, i) => ({ key: `${half.side} ${i}`, half, cards: some }))
  })
}
