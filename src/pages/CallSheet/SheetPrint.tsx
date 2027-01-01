import { useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { summaryOf } from '../../engine/facts'
import { usePrint, type PrintOptions } from '../../store/print'
import type { Play } from '../../types/play'
import { PaperPlay } from './PaperPlay'
import styles from './SheetPrint.module.css'
import { pagesOf, titleOf, type Card, type Half, type Page, type Paper } from './paper'

// Letter sizes to try on the coach's sheet, in points, biggest first.
const SIZES = [15, 14, 13, 12, 11, 10, 9.5, 9, 8.5, 8, 7.5, 7, 6.5, 6, 5.5, 5, 4.5, 4]

const Boxes = ({ count }: { count: number }) => Array.from({ length: count }, (_, i) => <i key={i} />)

type SheetPageProps = { half: Half; name?: string; plays: Play[]; options: PrintOptions; onSize?: (points: number) => void }

function SheetPage({ half: { side, calls, sections }, name, plays, options, onSize }: SheetPageProps) {
  const byId = new Map(plays.map((play) => [play.id, play]))
  const parts = useRef<HTMLDivElement>(null)
  // The biggest letters that still fit on the page. Too much makes another column, off the side.
  useLayoutEffect(() => {
    const fit = () => {
      const box = parts.current
      if (!box) return
      for (const size of SIZES) {
        box.style.fontSize = `${size}pt`
        if (box.scrollWidth <= box.clientWidth + 1 && box.scrollHeight <= box.clientHeight + 1) return onSize?.(size)
      }
      onSize?.(0)
    }
    fit()
    // The letters might not have downloaded yet, and they're a different width.
    let isGone = false
    void document.fonts.ready.then(() => isGone || fit())
    return () => {
      isGone = true
    }
  })
  return (
    <>
      <h1>
        <span>
          {titleOf(side)} {name && <em>{name}</em>}
        </span>
        <small>
          Timeouts <b>1st half</b> <Boxes count={3} /> <b>2nd half</b> <Boxes count={3} />
        </small>
      </h1>
      <div ref={parts} className={`${styles.parts} ${options.pictures ? styles.pictured : ''}`}>
        {sections
          .filter(({ section }) => (calls.sections[section] ?? []).length > 0)
          .map(({ section, title }) => (
            <section key={section} data-section={section}>
              <h2>{title}</h2>
              <ol>
                {calls.sections[section]!.flatMap((id) => byId.get(id) ?? []).map((play) => (
                  <li key={play.id}>
                    <b>{calls.numbers[play.id]}</b>
                    {options.pictures && <PaperPlay play={play} />}
                    <span>
                      {play.name}
                      <small>{summaryOf(play)}</small>
                    </span>
                    {/* A place to mark each time it's called. */}
                    <Boxes count={3} />
                  </li>
                ))}
              </ol>
            </section>
          ))}
      </div>
      <p className={styles.notes}>Notes</p>
    </>
  )
}

function WristCard({ card: { side, title, rows, label }, name, options: { cards, size } }: { card: Card; name?: string; options: PrintOptions }) {
  return (
    <section className={`${styles.card} ${size === 'youth' ? styles.youth : ''}`} data-cards={cards} data-side={side}>
      <h2>
        {label && <strong>{label}</strong>}
        {title} <span>{name}</span>
      </h2>
      <ol>
        {rows.map(({ number, play, job }) => (
          <li key={play.id}>
            <b>{number}</b>
            {cards === 'pictures' && <PaperPlay play={play} />}
            <span>{play.name}</span>
            {job && <em>{job}</em>}
          </li>
        ))}
      </ol>
    </section>
  )
}

type PaperPageProps = {
  page: Page
  name?: string
  plays: Play[]
  options: PrintOptions
  // Told how big the letters came out, in points. 0 is when it can't all fit.
  onSize?: (points: number) => void
}

export function PaperPage({ page: { half, cards }, name, plays, options, onSize }: PaperPageProps) {
  return (
    <div className={`${styles.paper} ${options.color ? styles.color : ''}`}>
      {cards ? (
        <div className={styles.cards}>
          {cards.map((card) => (
            <WristCard key={card.key} card={card} name={name} options={options} />
          ))}
        </div>
      ) : (
        <SheetPage half={half} name={name} plays={plays} options={options} onSize={onSize} />
      )}
    </div>
  )
}

type SheetPrintProps = { paper: Paper; name?: string; halves: Half[]; plays: Play[]; position?: string }

// What the printer gets, in place of the app. Until then it waits off the screen, since something
// hidden can't be measured.
export function SheetPrint({ paper, name, halves, plays, position }: SheetPrintProps) {
  const options = usePrint((state) => state.options)
  return createPortal(
    <div className={styles.waiting} data-print aria-hidden="true" inert>
      {pagesOf(paper, halves, plays, options, position).map((page) => (
        <PaperPage key={page.key} page={page} name={name} plays={plays} options={options} />
      ))}
    </div>,
    document.body,
  )
}
