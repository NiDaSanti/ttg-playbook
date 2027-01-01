import { create } from 'zustand'
import { syncedList } from '../storage/syncedList'
import { gameSchema, type Game } from '../types/game'

const saved = syncedList('games', gameSchema)

type Games = {
  // Oldest first.
  games: Game[]
  // Adds it, or changes it. Returns false if the browser refused to save.
  save: (game: Game) => boolean
}

export const useGames = create<Games>()((set) => ({
  games: saved.read(),
  save: (game) => {
    const games = saved.put(game)
    if (games) set({ games })
    return games !== undefined
  },
}))

saved.watch((games) => useGames.setState({ games }))
