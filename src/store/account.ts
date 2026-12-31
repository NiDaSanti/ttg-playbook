import { create } from 'zustand'
import { backend } from '../account/backend'
import { log } from '../log'
import type { Account } from '../types/account'

type AccountStore = {
  account?: Account
  // False until we've heard who is signed in, so the sign-in page doesn't flash first.
  isKnown: boolean
}

export const useAccount = create<AccountStore>()(() => ({ isKnown: backend === undefined }))

// Called once, when the app starts.
export function watchAccount() {
  backend?.watch((account) => {
    const before = useAccount.getState().account
    // Never the email: messages get copied and shared.
    if (account && !before) log('signedIn', { plan: account.plan })
    if (!account && before) log('signedOut')
    useAccount.setState({ account, isKnown: true })
  })
}
