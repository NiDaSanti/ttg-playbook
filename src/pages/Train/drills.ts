import type { DrillKind } from '../../types/rep'

export const DRILLS: Record<DrillKind, { title: string; who: string; badge: string; about: string; prompt: string }> = {
  open: {
    title: 'Find the open man',
    who: 'Quarterback',
    badge: 'Q',
    about: 'Drop back against a defense you haven’t been told about. Throw to whoever is open, before the rush gets there.',
    prompt: 'Look over the defense, then snap it and throw to the open man.',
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
}

// How many reps are in one set.
export const REPS = 10
