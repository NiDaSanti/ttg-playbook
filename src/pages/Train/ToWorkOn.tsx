import { toughest } from '../../engine/repStats'
import type { Group } from '../../types/play'
import type { DrillKind, RepResult } from '../../types/rep'
import { DRILLS, POSITIONS } from './drills'
import styles from './Train.module.css'

const MOST = 5
const nameOf = (group: Group) => POSITIONS.find(({ who }) => who === group)?.name

// The plays that keep being missed.
export function ToWorkOn({ reps, counts }: { reps: RepResult[]; counts: (kind: DrillKind, group?: Group) => boolean }) {
  const hardest = toughest(reps).filter(({ kind, group }) => counts(kind, group)).slice(0, MOST)
  if (hardest.length === 0) return null
  return (
    <section className={styles.panel} aria-labelledby="hardest">
      <h2 id="hardest">Plays to work on</h2>
      <p className={styles.note}>These come up more often. Get one right twice in a row and it’s off the list.</p>
      <ul>
        {hardest.map(({ kind, group, id, name, tries, missed }) => (
          <li key={`${kind} ${group} ${id}`}>
            <span>
              <strong>{name}</strong> {group ? nameOf(group) : DRILLS[kind].title}
            </span>
            <span>
              Missed {missed} of {tries}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
