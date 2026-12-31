import { create } from 'zustand'
import { formatOf } from '../engine/league'
import { savedList } from '../storage/savedList'
import type { League } from '../types/league'
import { sheetSchema, type Sheet } from '../types/sheet'

const saved = savedList('sheets', sheetSchema)

// A league with its own field or team size still gets a sheet.
export const sheetIdOf = (league: League): string => formatOf(league)?.id ?? `own-${league.playersPerSide}`

type Sheets = {
  sheets: Sheet[]
  // Adds it, or replaces the one for the same kind of football. Returns false if the browser refused to save.
  save: (sheet: Sheet) => boolean
}

// Call sheets, one for each kind of football.
export const useSheets = create<Sheets>()((set) => ({
  sheets: saved.read(),
  save: (sheet) => {
    const sheets = saved.change((all) => [...all.filter(({ id }) => id !== sheet.id), sheet])
    if (sheets) set({ sheets })
    return sheets !== undefined
  },
}))

saved.watch((sheets) => useSheets.setState({ sheets }))
