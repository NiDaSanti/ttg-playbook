import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { backend, type Backend } from '../../account/backend'
import { LivePlay } from '../../components/LivePlay/LivePlay'
import ui from '../../components/ui/ui.module.css'
import { plays } from '../../data/plays'
import { useAccount } from '../../store/account'
import { TeamSetup } from './TeamSetup'
import styles from './SignIn.module.css'

const OFFENSE = plays.find(({ id }) => id === 'slant')!
const DEFENSE = plays.find(({ id }) => id === 'cover-3')!

// The front door. A play runs behind it, so people see what this is before they read a word.
export function SignIn() {
  const { account, isKnown } = useAccount()
  // Set once they've answered the setup questions, which lead to their first play and not home.
  const [isLeaving, setIsLeaving] = useState(false)
  if (account?.team && !isLeaving) return <Navigate to="/" replace />

  return (
    // `data-studio` puts the taskbar away.
    <main className={`night ${styles.page}`} data-studio>
      <LivePlay offense={OFFENSE} defense={DEFENSE} className={styles.play} />
      <div className={styles.words}>
        <p className={styles.brand}>T.T.G Playbook</p>
        <h1 className={styles.title}>
          Draw it. Run it. <span>Teach it.</span>
        </h1>
        <p className={styles.pitch}>Draw a play, watch it in 3D, and see who comes open before you call it.</p>
      </div>
      <section className={styles.card}>
        {!backend ? <NotYet /> : !isKnown ? null : account ? <TeamSetup backend={backend} onLeave={() => setIsLeaving(true)} /> : <EmailForm backend={backend} />}
      </section>
    </main>
  )
}

function NotYet() {
  return (
    <>
      <h2>Accounts aren’t open yet</h2>
      <p className={styles.note}>You don’t need one. Everything works now, and your plays stay on this device.</p>
      <Link className={`${ui.button} ${ui.primary} ${styles.wide}`} to="/">
        Open the playbook
      </Link>
    </>
  )
}

function EmailForm({ backend }: { backend: Backend }) {
  const [email, setEmail] = useState('')
  const [isSent, setIsSent] = useState(false)
  const [isBusy, setIsBusy] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)

  async function run(work: Promise<boolean>) {
    setIsBusy(true)
    const isDone = await work.catch(() => false)
    setIsBusy(false)
    setHasFailed(!isDone)
    return isDone
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (await run(backend.sendLink(email.trim()))) setIsSent(true)
  }

  const problem = hasFailed && (
    <p className={styles.problem} role="alert">
      That didn’t work. Check your signal and try again.
    </p>
  )

  if (isSent) {
    const { openLink } = backend
    return (
      <>
        <h2>Check your email</h2>
        <p className={styles.note} role="status">
          {openLink ? 'Practice mode: no email was sent. It would go to ' : 'We sent a sign-in link to '}
          <strong>{email.trim()}</strong>.{!openLink && ' Open it on this device.'}
        </p>
        {openLink && (
          <button type="button" className={`${ui.button} ${ui.primary} ${styles.wide}`} disabled={isBusy} onClick={() => run(openLink(email.trim()))}>
            Pretend I opened the link
          </button>
        )}
        {problem}
        <button type="button" className={styles.quiet} onClick={() => setIsSent(false)}>
          Use another email
        </button>
      </>
    )
  }

  return (
    <form className={styles.form} onSubmit={submit}>
      <h2>Coaches, sign in</h2>
      <p className={styles.note}>New here? This makes your account too. There’s no password.</p>
      <label className={styles.field}>
        Email
        <input className={styles.input} type="email" name="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
      </label>
      <button type="submit" className={`${ui.button} ${ui.primary} ${styles.wide}`} disabled={isBusy}>
        Email me a link
      </button>
      {problem}
      <Link className={styles.quiet} to="/">
        Look around first
      </Link>
      <p className={styles.small}>Players: open the link your coach sent. You don’t need an account.</p>
    </form>
  )
}
