import { create } from 'zustand'
import { DEFAULT_LEAGUE } from '../engine/league'
import { log } from '../log'
import { savedOne } from '../storage/savedOne'
import { leagueSchema, type League } from '../types/league'

const saved = savedOne('league', leagueSchema)

type LeagueStore = {
  league: League
  // Returns false if the browser refused to save.
  change: (changes: Partial<League>) => boolean
}

// Kept in this browser only, until there are accounts.
export const useLeague = create<LeagueStore>()((set, get) => ({
  league: saved.read() ?? DEFAULT_LEAGUE,
  change: (changes) => {
    const league = { ...get().league, ...changes }
    if (!saved.write(league)) return false
    log('leagueChanged', { ...changes })
    set({ league })
    return true
  },
}))
