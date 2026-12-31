import type { Account, PlanId } from '../types/account'
import { practice } from './practice'

// Everything the app needs from a server for accounts and payments. The screens only know about
// this, so the real one can be plugged in without changing them.
export type Backend = {
  // True for the pretend one, so the screens can say that nothing is real.
  isPractice: boolean
  // Says who is signed in, right after it's called and again whenever that changes. This is the
  // only way the app learns about a new plan, so nobody can unlock one from the browser.
  watch: (onChange: (account: Account | undefined) => void) => void
  // Emails a link that signs them in, so there are no passwords to lose. The rest here give back
  // false when it didn't work.
  sendLink: (email: string) => Promise<boolean>
  // Practice only: what tapping the link in the email would do.
  openLink?: (email: string) => Promise<boolean>
  nameTeam: (team: string) => Promise<boolean>
  // Goes to the payment company's own page. Card numbers never come through this app.
  pay: (plan: Exclude<PlanId, 'free'>) => Promise<boolean>
  signOut: () => Promise<boolean>
}

// The finished app has none yet, so it works as it always has and doesn't show anything about
// accounts. When there's a real one, it goes here.
export const backend: Backend | undefined = import.meta.env.DEV ? practice : undefined
