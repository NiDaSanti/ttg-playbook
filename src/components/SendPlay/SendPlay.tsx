import { Check, Copy, Send, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { openLink, packLink } from '../../data/sendLink'
import { matchUp, offenseWins } from '../../engine/matchup'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import type { Play } from '../../types/play'
import ui from '../ui/ui.module.css'
import styles from './SendPlay.module.css'

type SendPlayProps = { play: Play; opponents: Play[]; opponent?: Play; onClose: () => void }

// Who they'll face, when the coach hasn't picked: their own matchups, or one it works against.
function firstLook(play: Play, opponents: Play[]): Play | undefined {
  const isGood = (other: Play) => {
    const { outcome } = matchUp(play, other)
    return outcome !== undefined && offenseWins(outcome) === (play.category === 'offense')
  }
  return (
    opponents.find(({ id }) => id === play.id) ??
    opponents.find(({ id }) => id === play.beats) ??
    // A plain coverage is easier to learn against than a blitz.
    opponents.find((other) => other.kind === 'coverage' && isGood(other)) ??
    opponents.find(isGood) ??
    opponents[0]
  )
}

// A link that puts a player inside the play.
export function SendPlay({ play, opponents, opponent, onClose }: SendPlayProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const drafts = useCustomPlays((state) => state.drafts)
  const league = useLeague((state) => state.league)
  const [vs, setVs] = useState(() => (opponent ?? firstLook(play, opponents))?.id ?? '')
  const [said, setSaid] = useState('')
  const code = useMemo(() => packLink(play, opponents.find(({ id }) => id === vs), drafts, league), [play, opponents, vs, drafts, league])
  const link = `${location.origin}/step#${code}`
  // Better to find out here than from a player whose link doesn't open.
  const isBroken = useMemo(() => openLink(code) === undefined, [code])
  const isLocal = /^(localhost|127\.|\[::1\])/.test(location.hostname)

  useEffect(() => {
    const element = dialog.current
    element?.showModal()
    return () => element?.close()
  }, [])

  async function share() {
    try {
      await navigator.share({ title: play.name, text: `Step into ${play.name}. Pick your position and run it.`, url: link })
    } catch (error) {
      // Closing the share sheet isn't a problem to tell anyone about.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setSaid('Sharing didn’t work here. Copy the link instead.')
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setSaid('Copied. Paste it in a text or your team chat.')
    } catch {
      setSaid('Your browser wouldn’t copy it. Press and hold the link to copy it yourself.')
    }
  }

  const canShare = 'share' in navigator
  return (
    <dialog ref={dialog} className={styles.dialog} aria-label="Send to players" onCancel={onClose}>
      <header>
        <h2>Send {play.name}</h2>
        <button type="button" className={ui.iconButton} aria-label="Close" onClick={onClose}>
          <X size={20} aria-hidden />
        </button>
      </header>
      <p>Your players tap the link, pick their position and run the play through their own eyes. There’s nothing to install.</p>
      {opponents.length > 0 && (
        <label className={styles.field}>
          They’ll face
          <select
            value={vs}
            onChange={(event) => {
              setVs(event.target.value)
              setSaid('')
            }}
          >
            <option value="">Nobody</option>
            {opponents.map(({ id, name }) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </label>
      )}
      <input className={styles.link} aria-label="Link" readOnly value={link} onFocus={(event) => event.target.select()} />
      <div className={styles.buttons}>
        {canShare && (
          <button type="button" className={`${ui.button} ${ui.primary}`} disabled={isBroken} onClick={share}>
            <Send size={18} aria-hidden /> Send
          </button>
        )}
        <button type="button" className={`${ui.button} ${canShare ? '' : ui.primary}`} disabled={isBroken} onClick={copy}>
          {said.startsWith('Copied') ? <Check size={18} aria-hidden /> : <Copy size={18} aria-hidden />} Copy link
        </button>
        <a className={ui.button} href={link} target="_blank" rel="noreferrer">
          Try it
        </a>
      </div>
      <p className={styles.said} role="status">
        {isBroken ? 'This play has too much drawn on it to fit in a link. Take out some of the spots on its routes, then send it.' : said}
      </p>
      {isLocal && <p className={styles.note}>The app is only running on this computer, so this link won’t open for anyone else yet. It will once the app is online.</p>}
    </dialog>
  )
}
