import { useEffect, useRef, useState } from 'react'
import ui from '../../components/ui/ui.module.css'
import type { Play, Side } from '../../types/play'
import type { Down, Ending } from '../../types/result'
import { DownPicker } from './DownPicker'
import styles from './GameDay.module.css'
import { LookPicker } from './LookPicker'
import { Stepper } from '../../components/Stepper/Stepper'

export type Logged = { now: Down; look: string; yards: number; ending: Ending }

type LogResultProps = {
  play: Play
  side: Side
  now: Down
  look: string
  opponents: Play[]
  // Returns false if it couldn't be saved.
  onSave: (logged: Logged) => boolean
  onClose: () => void
}

const ENDINGS: { ending: Ending; title: string }[] = [
  { ending: 'normal', title: 'Play over' },
  { ending: 'touchdown', title: 'Touchdown' },
  { ending: 'turnover', title: 'Turnover' },
]

export function LogResult(props: LogResultProps) {
  const { play, side, opponents, onSave, onClose } = props
  const dialog = useRef<HTMLDialogElement>(null)
  const [now, setNow] = useState(props.now)
  const [look, setLook] = useState(props.look)
  const [yards, setYards] = useState(0)
  const [ending, setEnding] = useState<Ending>('normal')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="Log result" onCancel={onClose}>
      <h2 className={styles.dialogTitle}>{play.name}</h2>
      <div className={styles.form}>
        <div className={styles.fields}>
          <DownPicker value={now} onChange={setNow} />
          <LookPicker side={side} plays={opponents} value={look} onChange={setLook} />
        </div>
        <div className={styles.fields}>
          <Stepper
            label={side === 'offense' ? 'Yards gained' : 'Yards given up'}
            value={yards}
            min={-99}
            max={99}
            onChange={setYards}
          />
          <div className={styles.choices} role="group" aria-label="How it ended">
            {ENDINGS.map((option) => (
              <button
                key={option.ending}
                type="button"
                aria-pressed={option.ending === ending}
                onClick={() => setEnding(option.ending)}
              >
                {option.title}
              </button>
            ))}
          </div>
          {failed && (
            <p className={styles.error} role="alert">
              Your browser wouldn't save this result.
            </p>
          )}
          <div className={styles.dialogButtons}>
            <button type="button" className={ui.button} onClick={onClose}>
              Cancel
            </button>
            <button
              type="button"
              className={`${ui.button} ${ui.primary}`}
              onClick={() => setFailed(!onSave({ now, look, yards, ending }))}
            >
              Save result
            </button>
          </div>
        </div>
      </div>
    </dialog>
  )
}
