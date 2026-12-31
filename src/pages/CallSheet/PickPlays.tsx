import { Check, Search } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import ui from '../../components/ui/ui.module.css'
import { findPlays } from '../../data/families'
import type { SectionInfo } from '../../engine/callSheet'
import { summaryOf } from '../../engine/facts'
import { situationSchema, type Play } from '../../types/play'
import type { Calls } from '../../types/sheet'
import styles from './CallSheet.module.css'

type PickPlaysProps = {
  info: SectionInfo
  plays: Play[]
  calls: Calls
  // Starred plays and the coach's own, which go at the top.
  first: string[]
  failed: boolean
  onToggle: (id: string) => void
  onClose: () => void
}

// Every play, to tap onto one part of the sheet. It stays open, since a coach adds a few at a time.
export function PickPlays({ info: { section, title }, plays, calls, first, failed, onToggle, onClose }: PickPlaysProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [find, setFind] = useState('')
  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  const situation = situationSchema.safeParse(section).data
  const suits = (play: Play) => situation !== undefined && (play.goodOn?.includes(situation) ?? false)
  const rank = (play: Play) => (first.includes(play.id) ? 2 : 0) + (suits(play) ? 1 : 0)
  const shown = findPlays(plays, find).sort((a, b) => rank(b) - rank(a))
  const on = calls.sections[section] ?? []

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label={`Add plays to ${title}`} onCancel={onClose}>
      <header>
        <h2>{title}</h2>
        <button type="button" className={`${ui.button} ${ui.primary}`} onClick={onClose}>
          Done
        </button>
      </header>
      <label className={styles.search}>
        <Search size={18} aria-hidden />
        <input type="text" inputMode="search" aria-label="Find a play" placeholder="Find a play" value={find} onChange={(event) => setFind(event.target.value)} />
      </label>
      {failed && (
        <p className={styles.error} role="alert">
          Your browser wouldn’t save that. Its storage may be full or turned off.
        </p>
      )}
      <ul>
        {shown.map((play) => (
          <li key={play.id}>
            <button type="button" aria-pressed={on.includes(play.id)} onClick={() => onToggle(play.id)}>
              <span className={styles.picture}>
                <PlayDiagram play={play} />
              </span>
              <span className={styles.words}>
                <strong>{play.name}</strong>
                {[first.includes(play.id) && 'Yours', suits(play) && 'Good for this', summaryOf(play)].filter(Boolean).join(' · ')}
              </span>
              <span className={styles.tick}>{on.includes(play.id) && <Check size={20} aria-hidden />}</span>
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className={styles.note}>No play matches “{find}”.</p>}
    </dialog>
  )
}
