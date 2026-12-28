import { useMemo } from 'react'
import { Link, useLocation } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import ui from '../../components/ui/ui.module.css'
import { openLink } from '../../data/sendLink'
import { StepIn } from './StepIn'
import styles from './Step.module.css'

// Where a link from a coach opens. The play is in the address, after the #.
export function StepPage() {
  const code = useLocation().hash.slice(1)
  const sent = useMemo(() => openLink(code), [code])
  if (sent) return <StepIn key={code} sent={sent} />
  return (
    <>
      <PageHeader title="This link doesn’t work" />
      <main className={styles.broken}>
        <p>Part of it may be missing, or the play has changed since it was sent. Ask your coach to send it again.</p>
        <Link className={ui.button} to="/">
          Open the playbook
        </Link>
      </main>
    </>
  )
}
