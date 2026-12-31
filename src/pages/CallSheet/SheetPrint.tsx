import { createPortal } from 'react-dom'
import type { SectionInfo } from '../../engine/callSheet'
import type { Play, Side } from '../../types/play'
import type { Calls } from '../../types/sheet'
import styles from './SheetPrint.module.css'

export type Paper = 'sheet' | 'wrist'

// How many calls fit on one wristband card and can still be read, and how many cards fit on a page.
const ON_CARD = 30
const CARDS = 6
// Past this many, the words on the coach's sheet get smaller so it stays on one page.
const ROOMY = 45

type SheetPrintProps = { paper: Paper; name?: string; side: Side; calls: Calls; sections: SectionInfo[]; plays: Play[] }

// The sheet on paper, in black and white. It's only there while printing, in place of the app.
export function SheetPrint({ paper, name, side, calls, sections, plays }: SheetPrintProps) {
  const nameOf = (id: string) => plays.find((play) => play.id === id)?.name
  const title = side === 'offense' ? 'Offense' : 'Defense'
  if (paper === 'wrist') {
    const numbered = Object.entries(calls.numbers).sort(([, a], [, b]) => a - b)
    const cards = Array.from({ length: Math.ceil(numbered.length / ON_CARD) }, (_, i) => numbered.slice(i * ON_CARD, (i + 1) * ON_CARD))
    // Fills the page with copies, always in whole sets.
    const sets = Math.max(1, Math.floor(CARDS / cards.length))
    return createPortal(
      <div className={styles.paper} data-print>
        <div className={styles.cards}>
          {Array.from({ length: sets }, (_, set) =>
            cards.map((card, i) => (
              <section key={`${set} ${i}`} className={styles.card}>
                <h2>
                  {title} {cards.length > 1 && `${i + 1} of ${cards.length}`} <span>{name}</span>
                </h2>
                <ol>
                  {card.map(([id, number]) => (
                    <li key={id}>
                      <b>{number}</b> <span>{nameOf(id)}</span>
                    </li>
                  ))}
                </ol>
              </section>
            )),
          )}
        </div>
      </div>,
      document.body,
    )
  }
  const total = sections.reduce((sum, { section }) => sum + (calls.sections[section]?.length ?? 0), 0)
  return createPortal(
    <div className={styles.paper} data-print>
      <h1>
        {title} call sheet <span>{name}</span>
      </h1>
      <div className={`${styles.parts} ${total > ROOMY ? styles.tight : ''}`}>
        {sections
          .filter(({ section }) => (calls.sections[section] ?? []).length > 0)
          .map(({ section, title: heading }) => (
            <section key={section}>
              <h2>{heading}</h2>
              <ol>
                {calls.sections[section]!.map((id) => (
                  <li key={id}>
                    <b>{calls.numbers[id]}</b> <span>{nameOf(id)}</span>
                    {/* A place to mark each time it's called. */}
                    <i />
                    <i />
                    <i />
                  </li>
                ))}
              </ol>
            </section>
          ))}
      </div>
    </div>,
    document.body,
  )
}
