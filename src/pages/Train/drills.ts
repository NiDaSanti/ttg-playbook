import type { Practice } from '../../store/practice'
import type { Side } from '../../types/play'
import type { DrillKind } from '../../types/rep'

export const DRILLS: Record<DrillKind, { title: string; who: string; badge: string; about: string; prompt: string }> = {
  job: {
    title: 'Know your job',
    who: 'Every position',
    badge: '?',
    about: 'You get the name of the play and say what you do on it. Then watch yourself do it.',
    prompt: '',
  },
  open: {
    title: 'Find the open receiver',
    who: 'Quarterback',
    badge: 'Q',
    about: 'Drop back against a defense you haven’t been told about. Throw to whoever is open, before the rush gets there.',
    prompt: 'Look over the defense, then snap it and throw to whoever is open.',
  },
  'run-pass': {
    title: 'Run or pass',
    who: 'Linebacker',
    badge: 'M',
    about: 'Watch the line and the backs from the middle of the defense. Call run or pass as fast as you can.',
    prompt: 'Watch the line. Is it a run or a pass?',
  },
  'man-zone': {
    title: 'Man or zone',
    who: 'Receiver',
    badge: 'X',
    about: 'Run your route and see how the defenders move. Decide if they’re playing man or zone.',
    prompt: 'Run your route. Are they in man or zone?',
  },
  blitz: {
    title: 'Spot the blitz',
    who: 'Line and backs',
    badge: 'R',
    about: 'Someone extra may be coming. See where from, so you know who to block. Sometimes nobody comes.',
    prompt: 'Look for the extra rusher. Which side are they coming from?',
  },
  'run-way': {
    title: 'Which way?',
    who: 'Defensive line',
    badge: 'T',
    about: 'It’s a run. Watch the blocks in front of you and call which way it’s going, so you can get there first.',
    prompt: 'It’s a run. Which way is it going?',
  },
  route: {
    title: 'Name the route',
    who: 'Defensive back',
    badge: 'C',
    about: 'Watch one receiver and name the route as soon as you see the break.',
    prompt: 'Watch the receiver. What’s the route?',
  },
}

// A little of everything one side does.
export const MIXES: Record<Side, { title: string; about: string }> = {
  offense: { title: 'Offense, mixed', about: 'Your jobs, open receivers, coverages and blitzes, all in one set.' },
  defense: { title: 'Defense, mixed', about: 'Your jobs, runs, passes and routes, all in one set.' },
}

export const POSITIONS: { who: Practice['who']; name: string }[] = [
  { who: 'QB', name: 'Quarterback' },
  { who: 'RB', name: 'Running back' },
  { who: 'WR', name: 'Receiver' },
  { who: 'TE', name: 'Tight end' },
  { who: 'OL', name: 'Offensive line' },
  { who: 'DL', name: 'Defensive line' },
  { who: 'LB', name: 'Linebacker' },
  { who: 'DB', name: 'Defensive back' },
  { who: 'all', name: 'Everyone' },
]

// How many reps are in one set.
export const REPS = 10
