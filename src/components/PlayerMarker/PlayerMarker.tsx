import type { Ref } from 'react'
import { toTransform } from '../../engine/coords'
import type { Player } from '../../types/play'
import { STILL, armPath, footAt, legPath } from './limbs'
import styles from './PlayerMarker.module.css'

const CROSS = 'M-0.74 -0.74 L0.74 0.74 M0.74 -0.74 L-0.74 0.74'
const SIDES = [-1, 1] as const

type PlayerMarkerProps = {
  player: Pick<Player, 'id' | 'label' | 'side' | 'start'>
  // Lit up in the highlight color.
  watch?: boolean
  // Someone else's position is being studied.
  quiet?: boolean
  // This one is.
  picked?: boolean
  // The job, written beside the player.
  tag?: string
  // The viewer moves the marker through this ref on every frame.
  ref?: Ref<SVGGElement>
}

// A stick figure from above, the same one that's in 3D: an O on offense, an X on defense.
// The body turns with the run (see usePlayback). The head and its letter stay upright, so
// an X never turns into a plus.
export function PlayerMarker({ player, watch = false, quiet = false, picked = false, tag, ref }: PlayerMarkerProps) {
  const isOffense = player.side === 'offense'
  return (
    <g ref={ref} data-player={player.id} transform={toTransform(player.start)}>
      <g className={`${isOffense ? styles.offense : styles.defense} ${quiet ? styles.quiet : ''}`}>
        {/* Playback draws these: how fast he's going, in his team's color. */}
        <path data-streak className={styles.streak} />
        <ellipse className={styles.shadow} cx={0.2} cy={0.28} rx={1.05} ry={0.95} />
        {(watch || picked) && (
          <circle className={`${styles.ring} ${picked ? styles.picked : ''}`} r={1.5} />
        )}
        <g data-body transform={`rotate(${isOffense ? 0 : 180})`}>
          {/* A dark edge around every arm and leg, so they show up on the grass. */}
          <path data-outline className={styles.outline} d={SIDES.map((side) => legPath(side, STILL) + armPath(side, STILL)).join('')} />
          {SIDES.map((side) => (
            <path key={side} data-leg className={styles.limb} d={legPath(side, STILL)} />
          ))}
          {SIDES.map((side) => (
            <ellipse key={side} data-foot className={styles.foot} cx={side * 0.36} cy={footAt(STILL)} rx={0.17} ry={0.34} />
          ))}
          <path className={styles.limb} d="M-0.7 0.02 H0.7" />
          {SIDES.map((side) => (
            <path key={side} data-arm className={styles.limb} d={armPath(side, STILL)} />
          ))}
        </g>
        {isOffense ? (
          <>
            <circle className={styles.face} r={0.66} />
            <circle className={styles.edge} r={0.66} />
            <circle className={styles.head} r={0.66} />
          </>
        ) : (
          <>
            <path className={styles.edge} d={CROSS} />
            <path className={styles.head} d={CROSS} />
          </>
        )}
        <text className={styles.label} y={0.03}>
          {player.label}
        </text>
        {tag && (
          <text className={styles.tag} data-tag>
            {tag.split(' ').map((word, i, words) => (
              <tspan key={word} x={0} y={isOffense ? 1.65 + i * 0.6 : -1.65 - (words.length - 1 - i) * 0.6}>
                {word}
              </tspan>
            ))}
          </text>
        )}
      </g>
    </g>
  )
}
