import { Printer, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import { positionsOn } from '../../engine/wristband'
import { usePrint, type PrintOptions } from '../../store/print'
import type { Play } from '../../types/play'
import styles from './PrintWindow.module.css'
import { PaperPage, SheetPrint } from './SheetPrint'
import { READABLE, pagesOf, type Half, type Paper } from './paper'

// How wide a page is on the screen at full size: 10.2 inches.
const PAGE = 979.2
// The white edge around it, on both sides.
const EDGE = 16

type PrintWindowProps = {
  paper: Paper
  name?: string
  // The side being worked on comes first.
  halves: Half[]
  plays: Play[]
  onPaper: (paper: Paper) => void
  onClose: () => void
}

type PickProps<T> = { label: string; value: T; options: [value: T, name: string][]; onPick: (value: T) => void }

function Pick<T extends string | boolean>({ label, value, options, onPick }: PickProps<T>) {
  return (
    <div className={styles.pick} role="group" aria-label={label}>
      <span>{label}</span>
      <div>
        {options.map(([option, name]) => (
          <button key={String(option)} type="button" className={ui.button} aria-pressed={option === value} onClick={() => onPick(option)}>
            {name}
          </button>
        ))}
      </div>
    </div>
  )
}

const WHAT_CARDS: Record<PrintOptions['cards'], string> = {
  names: 'Every number and play name. Good for a coach or a quarterback.',
  pictures: 'A small drawing of each play, eight to a card. Good for young teams.',
  jobs: 'One for each position, with what that player does. If a number isn’t on it, that position isn’t in the play.',
}

// Shows the pages before they're printed, and how they can be changed.
export function PrintWindow({ paper, name, halves, plays, onPaper, onClose }: PrintWindowProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const preview = useRef<HTMLDivElement>(null)
  const { options, change } = usePrint()
  const [scale, setScale] = useState(0.5)
  const [points, setPoints] = useState<number>()
  const [position, setPosition] = useState('')
  const [half] = halves
  const positions = useMemo(() => (half ? positionsOn(plays.filter(({ id }) => id in half.calls.numbers), half.side) : []), [half, plays])

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])
  useEffect(() => {
    const watcher = new ResizeObserver(([{ contentRect }]) => setScale(Math.min(1, (contentRect.width - EDGE) / PAGE)))
    watcher.observe(preview.current!)
    return () => watcher.disconnect()
  }, [])

  const isWrist = paper === 'wrist'
  const chosen = options.both ? '' : position
  const pages = pagesOf(paper, halves, plays, options, chosen)
  const isTiny = !isWrist && points !== undefined && points < READABLE

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="Print" onCancel={onClose}>
      <header>
        <h2>Print</h2>
        <button type="button" className={`${ui.button} ${ui.primary}`} disabled={pages.length === 0} onClick={() => window.print()}>
          <Printer size={18} aria-hidden /> Print {pages.length} {pages.length === 1 ? 'page' : 'pages'}
        </button>
        <button type="button" className={ui.iconButton} aria-label="Close" onClick={onClose}>
          <X size={20} aria-hidden />
        </button>
      </header>
      <div className={styles.body}>
        <div className={styles.options}>
          <Pick label="What" value={paper} options={[['sheet', 'Call sheet'], ['wrist', 'Wristbands']]} onPick={onPaper} />
          {isWrist ? (
            <>
              <Pick label="On each one" value={options.cards} options={[['names', 'Names'], ['pictures', 'Pictures'], ['jobs', 'Their job']]} onPick={(cards) => change({ cards })} />
              <p>{WHAT_CARDS[options.cards]}</p>
              {options.cards === 'jobs' && !options.both && (
                <label className={styles.who}>
                  Who
                  <select value={positions.some(({ label }) => label === position) ? position : ''} onChange={(event) => setPosition(event.target.value)}>
                    <option value="">Every position</option>
                    {positions.map(({ label, name: role }) => (
                      <option key={label} value={label}>
                        {label}, {role.toLowerCase()}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <Pick label="Size" value={options.size} options={[['adult', 'Adult, 4¾ × 2⅜ in'], ['youth', 'Youth, 4 × 2 in']]} onPick={(size) => change({ size })} />
            </>
          ) : (
            <Pick label="Plays" value={options.pictures} options={[[true, 'Pictures'], [false, 'Names only']]} onPick={(pictures) => change({ pictures })} />
          )}
          {halves.length > 1 && (
            <Pick label="Sides" value={options.both} options={[[false, half.side === 'offense' ? 'Offense' : 'Defense'], [true, 'Both']]} onPick={(both) => change({ both })} />
          )}
          <Pick label="Ink" value={options.color} options={[[true, 'Color'], [false, 'Black']]} onPick={(color) => change({ color })} />
          {isTiny && (
            <p className={styles.warning} role="status">
              The words are small, to fit it all on one page. {options.pictures ? 'Try names only, or take' : 'Take'} a few plays off.
            </p>
          )}
          <p>
            {isWrist
              ? 'Print at 100%, not “fit to page”. Cut one out and try it in your wristband before you cut the rest.'
              : options.both && halves.length > 1
                ? 'Print on both sides of one page and you have the whole game in your hand.'
                : 'It prints sideways on one page, with boxes to mark each time you call a play.'}
          </p>
        </div>
        <div ref={preview} className={styles.preview} aria-hidden="true" inert>
          {pages.map((page) => (
            <div key={page.key} className={styles.page} style={{ height: `calc(7.4in * ${scale})` }}>
              <div style={{ transform: `scale(${scale})`, transformOrigin: '0 0' }}>
                <PaperPage page={page} name={name} plays={plays} options={options} onSize={setPoints} />
              </div>
            </div>
          ))}
        </div>
      </div>
      <SheetPrint paper={paper} name={name} halves={halves} plays={plays} position={chosen} />
    </dialog>
  )
}
