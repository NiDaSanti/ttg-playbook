import { memo } from 'react'
import { playersToWatch } from '../../engine/facts'
import { pathLength } from '../../engine/motion'
import type { Play, Position } from '../../types/play'
import styles from './SheetPrint.module.css'

// How far back and how deep it shows, in yards. A route that goes farther stops at the edge.
const BACK = 8
const DEEP = 17
const MIN_PATH = 2
const HEAD = 1.7

// Cut off at the top, so the arrow is still there on a deep route.
function cut(path: Position[]): Position[] {
  const over = path.findIndex(({ y }) => y > DEEP - 0.5)
  if (over < 1) return path
  const [a, b] = [path[over - 1], path[over]]
  const share = (DEEP - 0.5 - a.y) / (b.y - a.y || 1)
  return [...path.slice(0, over), { x: a.x + (b.x - a.x) * share, y: DEEP - 0.5 }]
}

function End({ path, isBlock }: { path: Position[]; isBlock: boolean }) {
  const end = path[path.length - 1]
  // Back far enough to know which way a curve is really going.
  const from = path.findLast(({ x, y }) => Math.hypot(end.x - x, end.y - y) > 0.8) ?? path[0]
  const angle = (Math.atan2(-(end.y - from.y), end.x - from.x) * 180) / Math.PI
  return <path transform={`translate(${end.x} ${-end.y}) rotate(${angle})`} d={isBlock ? 'M0 -1.3V1.3' : `M${-HEAD} ${-HEAD * 0.6}L0.4 0L${-HEAD} ${HEAD * 0.6}Z`} />
}

// A play drawn for paper: dark lines on white, and thick enough to see at an inch wide.
export const PaperPlay = memo(function PaperPlay({ play }: { play: Play }) {
  const width = play.fieldWidth ?? 53.3
  const watched = playersToWatch(play)
  const team = play.players.filter(({ side }) => side === play.category).sort((a, b) => Number(watched.has(a.id)) - Number(watched.has(b.id)))
  return (
    <svg className={styles.play} viewBox={`-1 ${-DEEP} ${width + 2} ${DEEP + BACK}`} aria-hidden="true">
      <path className={styles.scrimmage} d={`M-1 0H${width + 1}`} />
      {team.map(({ id, side, start, path: drawn, pathType, motion }) => {
        const path = cut(drawn)
        const isBlock = pathType === 'block'
        return (
          <g key={id} className={watched.has(id) ? styles.main : undefined}>
            {motion && side === 'offense' && <path className={styles.motion} d={`M${motion.x} ${-motion.y}L${start.x} ${-start.y}`} />}
            {pathLength(path) >= MIN_PATH && (
              <>
                <path className={styles.route} d={`M${path.map(({ x, y }) => `${x} ${-y}`).join('L')}`} />
                <End path={path} isBlock={isBlock} />
              </>
            )}
            {side === 'offense' ? <circle cx={start.x} cy={-start.y} r={1} /> : <path className={styles.route} d={`M${start.x - 0.9} ${-start.y - 0.9}l1.8 1.8m0 -1.8l-1.8 1.8`} />}
          </g>
        )
      })}
    </svg>
  )
})
