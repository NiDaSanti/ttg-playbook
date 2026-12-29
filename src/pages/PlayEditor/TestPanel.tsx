import { Check, Play as PlayIcon, Square, Star, X } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { looksFor } from '../../data/starters'
import { gradeOf, runGauntlet, type Test } from '../../engine/gauntlet'
import type { Draft } from '../../types/draft'
import type { Play } from '../../types/play'
import styles from './Panel.module.css'

const STARS = [1, 2, 3, 4, 5]
const CONFETTI = Array.from({ length: 28 }, (_, i) => i)
const COLORS = ['#ff7a1a', '#ffd23f', '#6fd3ff', '#46c878', '#ffffff']

type TestPanelProps = { draft: Draft; play: Play; running?: string; onRun: (test: Test) => void; ideas: ReactNode }

// The play against everything the other team might do, with a grade.
export function TestPanel({ draft, play, running, onRun, ideas }: TestPanelProps) {
  const isOffense = draft.category === 'offense'
  const tests = useMemo(
    () =>
      play.players.some(({ side }) => side === play.category)
        ? runGauntlet(play, looksFor(isOffense ? 'defense' : 'offense', draft))
        : [],
    [play, draft, isOffense],
  )
  if (tests.length === 0) {
    return (
        <p className={styles.about}>
          {isOffense
            ? 'Line up your offense and give someone a route or the ball. Then this runs your play against every defense we have for your kind of football.'
            : 'Line up your defense. Then this runs it against a mix of runs and passes for your kind of football.'}
        </p>
    )
  }
  const wins = tests.filter(({ isWin }) => isWin).length
  const { stars, title } = gradeOf(wins, tests.length)
  return (
    <>
      <div className={`night ${styles.grade}`} role="status">
        {stars === 5 && (
          <span className={styles.confetti} aria-hidden="true">
            {CONFETTI.map((i) => (
              <i key={i} style={{ left: `${(i * 37) % 100}%`, background: COLORS[i % COLORS.length], animationDelay: `${(i % 7) * 70}ms` }} />
            ))}
          </span>
        )}
        <span role="img" aria-label={`${stars} of 5 stars`}>
          {STARS.map((star) => (
            <Star key={star} size={26} className={star <= stars ? styles.lit : ''} aria-hidden />
          ))}
        </span>
        <strong>{title}</strong>
        {isOffense ? 'Works against' : 'Stops'} {wins} of {tests.length} {isOffense ? 'defenses' : 'plays'}
      </div>
      {ideas}
      <ul className={styles.roster}>
        {tests.map((test) => (
          <li key={test.opponent.id}>
            <button type="button" aria-label={`Run it against ${test.opponent.name}`} aria-pressed={test.opponent.id === running} onClick={() => onRun(test)}>
              {test.isWin ? <Check className={styles.win} size={22} aria-label="Works" /> : <X className={styles.loss} size={22} aria-label="Doesn’t work" />}
              <span className={styles.job}>
                <strong>{test.opponent.name}</strong>
                {test.text}
              </span>
              {test.opponent.id === running ? <Square size={17} fill="currentColor" aria-hidden /> : <PlayIcon size={17} aria-hidden />}
            </button>
          </li>
        ))}
      </ul>
      <p className={styles.about}>These players follow simple rules, so use the grade as a guide and not a promise.</p>
    </>
  )
}
