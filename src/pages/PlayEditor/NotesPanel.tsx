import { StickyNote, X } from 'lucide-react'
import ui from '../../components/ui/ui.module.css'
import type { FieldNote } from '../../types/play'
import styles from './Panel.module.css'

const MOST = 6

type NotesPanelProps = {
  notes: FieldNote[]
  fieldWidth: number
  // `sameStep` keeps typing to one undo.
  onChange: (notes: FieldNote[], sameStep?: boolean) => void
}

// What the coach wrote on the field.
export function NotesPanel({ notes, fieldWidth, onChange }: NotesPanelProps) {
  function add() {
    const number = Math.max(0, ...notes.map(({ id }) => Number(id.slice(1)) || 0)) + 1
    // Off to the side and deep, where there's room. Each new one goes below the last.
    onChange([...notes, { id: `n${number}`, x: fieldWidth / 2, y: Math.max(8, 22 - (notes.length % 5) * 3), text: '' }])
  }
  return (
    <div role="group" aria-label="Notes on the field">
      <h2 className={styles.heading}>
        Notes on the field <span>{notes.length > 0 ? 'Drag them where they help' : 'For your players'}</span>
      </h2>
      <div className={styles.details}>
        {notes.map((note, i) => (
          <div key={note.id} className={styles.saveAs}>
            <input
              className={styles.input}
              aria-label={`Note ${i + 1}`}
              placeholder="Watch the safety here"
              maxLength={60}
              autoFocus={note.text === '' && i === notes.length - 1}
              value={note.text}
              onChange={(event) => onChange(notes.map((other) => (other === note ? { ...note, text: event.target.value } : other)), true)}
            />
            <button type="button" className={ui.iconButton} aria-label={`Delete note ${i + 1}`} onClick={() => onChange(notes.filter((other) => other !== note))}>
              <X size={20} aria-hidden />
            </button>
          </div>
        ))}
        {notes.length < MOST && (
          <button type="button" className={ui.button} onClick={add}>
            <StickyNote size={17} aria-hidden /> Add a note
          </button>
        )}
      </div>
    </div>
  )
}
