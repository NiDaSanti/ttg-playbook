import { savedOne } from '../storage/savedOne'
import { accountSchema, type Account } from '../types/account'
import type { Backend } from './backend'

const saved = /* @__PURE__ */ savedOne('account', accountSchema.nullable())

let tell: (account: Account | undefined) => void = () => {}

function keep(account: Account | null): boolean {
  if (!saved.write(account)) return false
  tell(account ?? undefined)
  return true
}

function change(changes: Partial<Account>): boolean {
  const account = saved.read()
  return account ? keep({ ...account, ...changes }) : false
}

// A pretend server, for building the screens before there's a real one. It only runs in
// `npm run dev`: no email is sent, nobody pays, and the account stays in this browser.
export const practice: Backend = {
  isPractice: true,
  watch: (onChange) => {
    tell = onChange
    onChange(saved.read() ?? undefined)
  },
  sendLink: async () => true,
  openLink: async (email) => keep({ id: 'practice', email, plan: 'free' }),
  nameTeam: async (team) => change({ team }),
  pay: async (plan) => change({ plan }),
  signOut: async () => keep(null),
}
