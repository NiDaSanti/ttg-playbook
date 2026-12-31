import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { Link } from 'react-router'
import { PlayDiagram } from '../../components/PlayDiagram/PlayDiagram'
import ui from '../../components/ui/ui.module.css'
import { moveCall, removeCall, type SectionInfo } from '../../engine/callSheet'
import { summaryOf } from '../../engine/facts'
import { recordOf } from '../../engine/results'
import type { Play } from '../../types/play'
import type { Result } from '../../types/result'
import type { Calls } from '../../types/sheet'
import styles from './CallSheet.module.css'

type SheetPartProps = {
  info: SectionInfo
  calls: Calls
  plays: Play[]
  results: Result[]
  // It's this down right now.
  isNow: boolean
  isEditing: boolean
  logTo: (playId: string) => string
  onChange: (calls: Calls) => void
  onAdd: () => void
}

// One situation on the call sheet.
export function SheetPart({ info: { section, title, about }, calls, plays, results, isNow, isEditing, logTo, onChange, onAdd }: SheetPartProps) {
  const listed = (calls.sections[section] ?? []).flatMap((id) => plays.find((play) => play.id === id) ?? [])
  return (
    <section className={styles.part} data-section={section} data-now={isNow || undefined} aria-label={title}>
      <h2>
        {title} <span>{isNow ? 'Now' : about}</span>
      </h2>
      <ol>
        {listed.map((play, i) => {
          const { tries, wins } = recordOf(play.id, results)
          return (
            <li key={play.id}>
              <b className={styles.number}>{calls.numbers[play.id]}</b>
              <Link className={styles.play} to={`/plays/${play.id}`}>
                <span className={styles.picture}>
                  <PlayDiagram play={play} />
                </span>
                <span className={styles.words}>
                  <strong>{play.name}</strong>
                  {isEditing ? null : tries > 0 ? `Worked ${wins} of ${tries}` : summaryOf(play)}
                </span>
              </Link>
              {isEditing ? (
                <span className={styles.moves}>
                  <button type="button" aria-label={`Move ${play.name} up`} disabled={i === 0} onClick={() => onChange(moveCall(calls, section, play.id, -1))}>
                    <ArrowUp size={17} aria-hidden />
                  </button>
                  <button type="button" aria-label={`Move ${play.name} down`} disabled={i === listed.length - 1} onClick={() => onChange(moveCall(calls, section, play.id, 1))}>
                    <ArrowDown size={17} aria-hidden />
                  </button>
                  <button type="button" aria-label={`Take ${play.name} off`} onClick={() => onChange(removeCall(calls, section, play.id))}>
                    <X size={17} aria-hidden />
                  </button>
                </span>
              ) : (
                <Link className={`${ui.button} ${styles.log}`} to={logTo(play.id)} aria-label={`Log result: ${play.name}`}>
                  Log
                </Link>
              )}
            </li>
          )
        })}
      </ol>
      {isEditing && (
        <button type="button" className={`${ui.button} ${styles.add}`} aria-label={`Add plays to ${title}`} onClick={onAdd}>
          <Plus size={17} aria-hidden /> Add plays
        </button>
      )}
    </section>
  )
}
