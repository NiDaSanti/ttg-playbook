import { ArrowLeft, Check, Minus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router'
import { backend, type Backend } from '../../account/backend'
import { FEATURES, PLANS, planOf, playsLeft } from '../../account/plans'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import ui from '../../components/ui/ui.module.css'
import { useAccount } from '../../store/account'
import { useCustomPlays } from '../../store/customPlays'
import type { Account } from '../../types/account'
import styles from './AccountPage.module.css'

export function AccountPage() {
  const { account, isKnown } = useAccount()
  if (!isKnown) return null
  if (!backend || !account?.team) return <Navigate to="/sign-in" replace />
  return <Signed backend={backend} account={account} />
}

// Who's signed in, their team, and what they pay for.
function Signed({ backend, account }: { backend: Backend; account: Account }) {
  const drawn = useCustomPlays((state) => state.drafts.length)
  const [team, setTeam] = useState(account.team ?? '')
  const [isBusy, setIsBusy] = useState(false)
  const [message, setMessage] = useState('')
  const plan = planOf(account.plan)

  async function run(work: Promise<boolean>, done = '') {
    setIsBusy(true)
    const isDone = await work.catch(() => false)
    setIsBusy(false)
    setMessage(isDone ? done : 'That didn’t work. Check your signal and try again.')
  }

  function rename(event: FormEvent) {
    event.preventDefault()
    if (team.trim()) run(backend.nameTeam(team.trim()), 'Team name saved.')
  }

  return (
    <>
      <PageHeader
        start={
          <Link className={ui.iconButton} to="/settings" aria-label="Settings">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title="Account"
        subtitle={account.email}
      />
      <main className={styles.page}>
        {backend.isPractice && (
          <p className={styles.practice}>
            Practice mode. This account is only in this browser, and nobody is charged.
          </p>
        )}
        <section className={styles.panel}>
          <h2>Your team</h2>
          <form className={styles.rename} onSubmit={rename}>
            <input className={styles.input} aria-label="Team name" maxLength={40} required value={team} onChange={(event) => setTeam(event.target.value)} />
            <button type="submit" className={ui.button} disabled={isBusy || !team.trim() || team.trim() === account.team}>
              Save
            </button>
          </form>
          <p className={styles.note}>
            You’ve drawn {drawn} {drawn === 1 ? 'play' : 'plays'}.
            {plan.plays !== undefined && ` ${plan.name} has room for ${playsLeft(plan, drawn)} more.`} They’re saved on this device only, for now.
          </p>
          <button type="button" className={`${ui.button} ${styles.out}`} disabled={isBusy} onClick={() => run(backend.signOut())}>
            Sign out
          </button>
          <p className={styles.note}>Signing out leaves your plays on this device.</p>
          <p className={styles.message} role="status">
            {message}
          </p>
        </section>
        <section className={styles.panel}>
          <h2>Plans</h2>
          <p className={styles.note}>A first draft. Nothing is locked, and prices aren’t set.</p>
          <div className={styles.scroll}>
            <table className={styles.plans}>
              <thead>
                <tr>
                  <td />
                  {PLANS.map(({ id, name, cost, about }) => (
                    <th key={id} scope="col" className={id === account.plan ? styles.mine : undefined}>
                      <strong>{name}</strong>
                      <span>{cost}</span>
                      <span className={styles.about}>{about}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {FEATURES.map((feature) => (
                  <tr key={feature.name}>
                    <th scope="row">{feature.name}</th>
                    {PLANS.map(({ id }, i) => (
                      <td key={id} className={id === account.plan ? styles.mine : undefined}>
                        <Included value={feature.in[i]} />
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td />
                  {PLANS.map(({ id, name }) => (
                    <td key={id} className={id === account.plan ? styles.mine : undefined}>
                      {id === account.plan ? (
                        <strong>Your plan</strong>
                      ) : (
                        id !== 'free' && (
                          <button type="button" className={`${ui.button} ${ui.primary}`} aria-label={`Get ${name}`} disabled={isBusy} onClick={() => run(backend.pay(id), `You’re on ${name}.`)}>
                            Get it
                          </button>
                        )
                      )}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  )
}

function Included({ value }: { value: boolean | string }) {
  if (typeof value === 'string') return value
  const Icon = value ? Check : Minus
  return <Icon size={18} className={value ? styles.yes : styles.no} role="img" aria-label={value ? 'Yes' : 'No'} />
}
