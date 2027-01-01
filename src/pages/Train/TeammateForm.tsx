import { useState, type FormEvent } from 'react'
import ui from '../../components/ui/ui.module.css'
import { groupSchema, type Group } from '../../types/play'
import { LONGEST_NAME, type Teammate } from '../../types/teammate'
import { newId } from '../../utils/newId'
import { POSITIONS } from './drills'
import styles from './Report.module.css'

type TeammateFormProps = {
  // Left out to add someone new.
  teammate?: Teammate
  onSave: (teammate: Teammate) => void
  onCancel: () => void
}

export function TeammateForm({ teammate, onSave, onCancel }: TeammateFormProps) {
  const [name, setName] = useState(teammate?.name ?? '')
  const [group, setGroup] = useState<Group>(teammate?.group ?? 'WR')

  function submit(event: FormEvent) {
    event.preventDefault()
    if (name.trim()) onSave({ id: teammate?.id ?? newId('teammate'), name: name.trim(), group })
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <label>
        First name or number
        <input autoFocus autoComplete="off" maxLength={LONGEST_NAME} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        Position
        <select value={group} onChange={(event) => setGroup(groupSchema.parse(event.target.value))}>
          {POSITIONS.filter(({ who }) => who !== 'all').map(({ who, name: position }) => (
            <option key={who} value={who}>
              {position}
            </option>
          ))}
        </select>
      </label>
      <div>
        <button type="submit" className={`${ui.button} ${ui.primary}`} disabled={!name.trim()}>
          {teammate ? 'Save' : 'Add'}
        </button>
        <button type="button" className={ui.button} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
