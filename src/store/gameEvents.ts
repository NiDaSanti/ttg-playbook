import { create } from 'zustand'
import { syncedList } from '../storage/syncedList'
import { gameEventSchema, type GameEvent } from '../types/game'

const saved = syncedList('gameEvents', gameEventSchema)

type GameEvents = {
  events: GameEvent[]
  // Both return false if the browser refused to save.
  save: (event: GameEvent) => boolean
  remove: (id: string) => boolean
}

// Kicks, penalties, timeouts and the rest of what happens between plays.
export const useGameEvents = create<GameEvents>()((set) => {
  function keep(events?: GameEvent[]) {
    if (events) set({ events })
    return events !== undefined
  }
  return {
    events: saved.read(),
    save: (event) => keep(saved.put(event)),
    remove: (id) => keep(saved.remove(id)),
  }
})

saved.watch((events) => useGameEvents.setState({ events }))
