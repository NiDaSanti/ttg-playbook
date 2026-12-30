// Making a play, in order. Any step can be opened at any time.
export type Step = 'line' | 'assign' | 'match' | 'test'

export const STEPS: { value: Step; name: string }[] = [
  { value: 'line', name: 'Line up' },
  { value: 'assign', name: 'Assign' },
  { value: 'match', name: 'Match up' },
  { value: 'test', name: 'Test it' },
]
