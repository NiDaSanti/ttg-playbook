import { Bookmark } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import ui from '../../components/ui/ui.module.css'
import styles from './Panel.module.css'

// `onSave` returns false if the browser wouldn't keep it.
type SaveAsProps = { label: string; suggestion: string; onSave: (name: string) => boolean }

// A button that asks for a name, then saves.
export function SaveAs({ label, suggestion, onSave }: SaveAsProps) {
  const [name, setName] = useState<string>()
  const [isFull, setIsFull] = useState(false)
  if (name === undefined) {
    return (
      <button type="button" className={ui.button} onClick={() => setName(suggestion)}>
        <Bookmark size={17} aria-hidden /> {label}
      </button>
    )
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!name?.trim()) return
    const isSaved = onSave(name.trim())
    setIsFull(!isSaved)
    if (isSaved) setName(undefined)
  }
  return (
    <form className={styles.saveAs} onSubmit={submit}>
      <input className={styles.input} aria-label="Name to save it as" maxLength={24} autoFocus value={name} onChange={(event) => setName(event.target.value)} />
      <button type="submit" className={`${ui.button} ${ui.primary}`} disabled={!name.trim()}>
        Keep
      </button>
      <button type="button" className={ui.button} onClick={() => setName(undefined)}>
        Cancel
      </button>
      {isFull && <p role="alert">Your browser wouldn’t save it. Its storage may be full or turned off.</p>}
    </form>
  )
}
