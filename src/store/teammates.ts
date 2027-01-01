import { create } from 'zustand'
import { syncedList } from '../storage/syncedList'
import { teammateSchema, type Teammate } from '../types/teammate'

const saved = syncedList('teammates', teammateSchema)

type Teammates = {
  teammates: Teammate[]
  // Adds someone, or changes them. Both return false if the browser refused to save.
  save: (teammate: Teammate) => boolean
  remove: (id: string) => boolean
}

export const useTeammates = create<Teammates>()((set) => {
  function keep(teammates?: Teammate[]) {
    if (teammates) set({ teammates })
    return teammates !== undefined
  }
  return {
    teammates: saved.read(),
    save: (teammate) => keep(saved.put(teammate)),
    remove: (id) => keep(saved.remove(id)),
  }
})

saved.watch((teammates) => useTeammates.setState({ teammates }))
