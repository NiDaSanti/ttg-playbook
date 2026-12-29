import { create } from 'zustand'
import { DEFAULT_LEAGUE } from '../engine/league'
import { log } from '../log'
import { leagueSchema, type League } from '../types/league'

const KEY = 'ttg-league'

function read(): League {
  try {
    const result = leagueSchema.safeParse(JSON.parse(localStorage.getItem(KEY) ?? 'null'))
    return result.success ? result.data : DEFAULT_LEAGUE
  } catch {
    return DEFAULT_LEAGUE
  }
}

type LeagueStore = {
  league: League
  // Returns false if the browser refused to save.
  change: (changes: Partial<League>) => boolean
}

// Kept in this browser only, until there are accounts.
export const useLeague = create<LeagueStore>()((set, get) => ({
  league: read(),
  change: (changes) => {
    const league = { ...get().league, ...changes }
    try {
      localStorage.setItem(KEY, JSON.stringify(league))
    } catch {
      log('saveRefused', { list: KEY })
      return false
    }
    log('leagueChanged', { ...changes })
    set({ league })
    return true
  },
}))
