import { create } from 'zustand'
import { myFormationSchema, myRouteSchema, type MyFormation, type MyRoute } from '../types/library'
import { savedList } from './savedList'

const formations = savedList('ttg-my-formations', myFormationSchema)
const routes = savedList('ttg-my-routes', myRouteSchema)

type Library = {
  formations: MyFormation[]
  routes: MyRoute[]
  // These return false if the browser refused to save.
  saveFormation: (formation: MyFormation) => boolean
  saveRoute: (route: MyRoute) => boolean
  removeFormation: (id: string) => boolean
  removeRoute: (id: string) => boolean
}

// Each one reads storage again first, in case another tab saved something.
export const useLibrary = create<Library>()((set) => {
  function keepFormations(update: (list: MyFormation[]) => MyFormation[]): boolean {
    const list = update(formations.read())
    const isSaved = formations.write(list)
    if (isSaved) set({ formations: list })
    return isSaved
  }
  function keepRoutes(update: (list: MyRoute[]) => MyRoute[]): boolean {
    const list = update(routes.read())
    const isSaved = routes.write(list)
    if (isSaved) set({ routes: list })
    return isSaved
  }
  return {
    formations: formations.read(),
    routes: routes.read(),
    saveFormation: (formation) => keepFormations((list) => [...list, formation]),
    saveRoute: (route) => keepRoutes((list) => [...list, route]),
    removeFormation: (id) => keepFormations((list) => list.filter((other) => other.id !== id)),
    removeRoute: (id) => keepRoutes((list) => list.filter((other) => other.id !== id)),
  }
})
