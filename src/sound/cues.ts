import { read, tracksOf } from '../components/Stage/tracks'
import type { Ball, Pass } from '../engine/matchup'
import { playDuration } from '../engine/motion'
import type { Play } from '../types/play'
import type { Options, SoundName } from './sounds'

// `time` is seconds after the snap. `wait` in the options is for what comes after the play ends.
export type Cue = { time: number; name: SoundName; options?: Options; isCrowd?: boolean }

// A run this long gets a cheer.
const GOOD_RUN = 4
// This locked up, and the pads have hit.
const LOCKED = 0.5
// Two hits closer than this sound like one.
const APART = 0.05

// What there is to hear in a play, in order. It's the same moments 3D shows.
export function cuesOf(play: Play, ball?: Ball, thrown?: Pass, until = Infinity): Cue[] {
  const end = playDuration(play)
  if (end <= 0) return []
  const { list, begin, pass, runner, tackle } = tracksOf(play, ball, thrown)
  const middle = (play.fieldWidth ?? 53.3) / 2
  const sideOf = (index: number, time: number) => (read(list[index].x, begin, time) - middle) / middle
  const cues: Cue[] = [{ time: 0, name: 'snap' }]

  const hits: Cue[] = []
  list.forEach(({ player, grip }, i) => {
    if (player.side !== 'offense') return
    for (let time = 0.02; time < end; time += 0.02) {
      if (read(grip, begin, time) < LOCKED || read(grip, begin, time - 0.02) >= LOCKED) continue
      hits.push({ time, name: 'pads', options: { side: sideOf(i, time), strength: 0.55 } })
    }
  })
  hits.sort((a, b) => a.time - b.time).forEach((hit) => {
    const last = cues.at(-1)!
    if (last.name !== 'pads' || hit.time - last.time > APART) cues.push(hit)
  })

  if (pass) {
    cues.push({ time: pass.thrown, name: 'throw', options: { long: Math.max(0.1, pass.caught - pass.thrown), side: sideOf(pass.receiver, pass.caught) / 2 } })
    const options = { side: sideOf(pass.receiver, pass.caught) }
    cues.push({ time: pass.caught, name: pass.isMissed ? 'drop' : 'catch', options })
    cues.push({ time: pass.caught, name: pass.isMissed ? 'groan' : 'cheer', options: { wait: 0.1 }, isCrowd: true })
  } else if (runner) cues.push({ time: runner.from, name: 'handoff', options: { side: sideOf(runner.index, runner.from) } })

  if (runner) {
    // Whoever has the ball, running.
    const { steps } = list[runner.index]
    for (let time = runner.from + 0.1; time < end; time += 0.02) {
      if (Math.floor(read(steps, begin, time)) > Math.floor(read(steps, begin, time - 0.02))) cues.push({ time, name: 'step', options: { side: sideOf(runner.index, time) } })
    }
  }

  // A drill that stops early isn't over, so nobody blows the whistle.
  if (until >= end) {
    if (tackle) cues.push({ time: end, name: 'hit', options: { side: sideOf(tackle.down, end) } })
    if (runner && !pass) {
      const isGood = read(list[runner.index].y, begin, end) >= GOOD_RUN
      cues.push({ time: end, name: isGood ? 'cheer' : 'groan', options: { wait: 0.15 }, isCrowd: true })
    }
    cues.push({ time: end, name: 'whistle', options: { wait: tackle ? 0.55 : 0.1 }, isCrowd: true })
  }
  return cues.filter(({ time }) => time <= until).sort((a, b) => a.time - b.time)
}
