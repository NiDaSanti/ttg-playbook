import type { PlanId } from '../types/account'

export type Plan = {
  id: PlanId
  name: string
  // How it's paid for. Prices go here once they're decided.
  cost: string
  about: string
  // How many plays a coach can draw. Missing means as many as they like.
  plays?: number
}

// A first draft, until the partners agree. Nothing is locked yet: these are only shown.
export const PLANS: Plan[] = [
  { id: 'free', name: 'Free', cost: 'Free', about: 'Try it out', plays: 10 },
  { id: 'license', name: 'License', cost: 'Pay once', about: 'One coach, one device' },
  { id: 'team', name: 'Team', cost: 'Pay yearly', about: 'A whole staff and team' },
]

// What each plan comes with, in the order of PLANS. Words where yes or no isn't enough.
export const FEATURES: { name: string; in: [boolean | string, boolean | string, boolean | string] }[] = [
  { name: 'Watch plays in 3D', in: [true, true, true] },
  { name: 'Open plays you’re sent', in: [true, true, true] },
  { name: 'Built-in playbook', in: ['Starter set', 'All', 'All'] },
  { name: 'Plays you draw', in: ['10', 'No limit', 'No limit'] },
  { name: 'Practice drills', in: ['A few', 'All', 'All'] },
  { name: 'Roster and depth chart', in: [false, 'This device', 'Shared'] },
  { name: 'Your plays on every device', in: [false, false, true] },
  { name: 'Assistant coaches', in: [false, false, true] },
]

export const planOf = (id: PlanId): Plan => PLANS.find((plan) => plan.id === id)!

// How many more plays can be drawn. Going over the limit never takes any away.
export const playsLeft = ({ plays = Infinity }: Plan, drawn: number): number => Math.max(0, plays - drawn)
