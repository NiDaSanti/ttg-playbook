import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { runGauntlet, type Test } from '../../engine/gauntlet'
import type { Play } from '../../types/play'
import styles from './PlaySheet.module.css'

// Opponents tried at a time, so turning the page never waits for this.
const BATCH = 2
const SHOWN = 3
const known = new WeakMap<Play, Map<Play[], Test[]>>()

// What the play works against, found by running it against everything in the playbook.
export function Strengths({ play, opponents }: { play: Play; opponents: Play[] }) {
  const [tests, setTests] = useState(() => known.get(play)?.get(opponents))
  useEffect(() => {
    if (tests) return
    const found: Test[] = []
    let i = 0
    let timer = setTimeout(function next() {
      found.push(...runGauntlet(play, opponents.slice(i, i + BATCH)))
      i += BATCH
      if (i < opponents.length) {
        timer = setTimeout(next, 0)
        return
      }
      known.set(play, (known.get(play) ?? new Map<Play[], Test[]>()).set(opponents, found))
      setTests(found)
    }, 250)
    return () => clearTimeout(timer)
  }, [play, opponents, tests])

  if (tests?.length === 0) return null
  const wins = tests?.filter(({ isWin }) => isWin) ?? []
  const losses = tests?.filter(({ isWin }) => !isWin) ?? []
  return (
    <section className={styles.strengths} aria-label="What it works against" aria-busy={!tests}>
      <h2>Works against</h2>
      {tests ? (
        <>
          <p>
            {wins.length} of {tests.length} {play.category === 'offense' ? 'defenses' : 'offensive plays'} in this playbook.
          </p>
          <Names title="Good against" tests={wins} play={play} />
          <Names title="Trouble with" tests={losses} play={play} />
        </>
      ) : (
        <p>Checking…</p>
      )}
    </section>
  )
}

function Names({ title, tests, play }: { title: string; tests: Test[]; play: Play }) {
  if (tests.length === 0) return null
  // Spread out, since neighbors in the playbook are much the same.
  const step = Math.max(1, Math.floor(tests.length / SHOWN))
  const picked = tests.filter((_, i) => i % step === 0).slice(0, SHOWN)
  return (
    <p>
      {title}{' '}
      {picked.map(({ opponent, text }, i) => (
        <span key={opponent.id}>
          {i > 0 && ', '}
          <Link to={`/plays/${play.id}?vs=${opponent.id}`} state={{ picked: true }} replace title={text}>
            {opponent.name}
          </Link>
        </span>
      ))}
    </p>
  )
}
