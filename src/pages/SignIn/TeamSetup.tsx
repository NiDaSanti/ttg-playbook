import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router'
import type { Backend } from '../../account/backend'
import ui from '../../components/ui/ui.module.css'
import { FORMATS, formatOf } from '../../engine/league'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import type { Side } from '../../types/play'
import styles from './SignIn.module.css'

const SIDES: { side: Side; name: string }[] = [
  { side: 'offense', name: 'Offense' },
  { side: 'defense', name: 'Defense' },
]

// The first time in. Three questions, then straight to drawing a play.
export function TeamSetup({ backend, onLeave }: { backend: Backend; onLeave: () => void }) {
  const { league, change } = useLeague()
  const drawn = useCustomPlays((state) => state.drafts.length)
  const now = formatOf(league)?.id ?? ''
  const [team, setTeam] = useState('')
  const [format, setFormat] = useState(now)
  const [side, setSide] = useState<Side>('offense')
  const [isBusy, setIsBusy] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)
  const navigate = useNavigate()

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!team.trim()) return
    setIsBusy(true)
    onLeave()
    // Left alone, any rules the coach already changed stay the way they are.
    const picked = format === now ? undefined : FORMATS.find(({ id }) => id === format)
    const isKept = (!picked || change(picked.league)) && (await backend.nameTeam(team.trim()).catch(() => false))
    setIsBusy(false)
    setHasFailed(!isKept)
    if (isKept) navigate(`/plays/new?side=${side}`, { replace: true })
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <h2>Set up your team</h2>
      <label className={styles.field}>
        Team name
        <input className={styles.input} name="team" autoComplete="organization" maxLength={40} required value={team} onChange={(event) => setTeam(event.target.value)} />
      </label>
      <label className={styles.field}>
        Type of football
        <select className={styles.input} value={format} onChange={(event) => setFormat(event.target.value)}>
          {now === '' && <option value="">My own rules</option>}
          {FORMATS.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <fieldset className={styles.sides}>
        <legend>Your first play</legend>
        {SIDES.map(({ side: option, name }) => (
          <button key={option} type="button" className={ui.button} aria-pressed={side === option} onClick={() => setSide(option)}>
            {name}
          </button>
        ))}
      </fieldset>
      <button type="submit" className={`${ui.button} ${ui.primary} ${styles.wide}`} disabled={isBusy}>
        Draw my first play
      </button>
      {hasFailed && (
        <p className={styles.problem} role="alert">
          That didn’t save. Try again.
        </p>
      )}
      {drawn > 0 && (
        <p className={styles.small}>
          The {drawn === 1 ? 'play' : `${drawn} plays`} you’ve already drawn {drawn === 1 ? 'is' : 'are'} still here.
        </p>
      )}
    </form>
  )
}
