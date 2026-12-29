import { create } from 'zustand'
import { savedList } from '../storage/savedList'
import { myFormationSchema, myRouteSchema, type MyFormation, type MyRoute } from '../types/library'

const savedFormations = savedList('formations', myFormationSchema)
const savedRoutes = savedList('routes', myRouteSchema)

type Library = {
  formations: MyFormation[]
  routes: MyRoute[]
  // These return false if the browser refused to save.
  saveFormation: (formation: MyFormation) => boolean
  saveRoute: (route: MyRoute) => boolean
  removeFormation: (id: string) => boolean
  removeRoute: (id: string) => boolean
}

export const useLibrary = create<Library>()((set) => {
  function keepFormations(update: (list: MyFormation[]) => MyFormation[]): boolean {
    const formations = savedFormations.change(update)
    if (formations) set({ formations })
    return formations !== undefined
  }
  function keepRoutes(update: (list: MyRoute[]) => MyRoute[]): boolean {
    const routes = savedRoutes.change(update)
    if (routes) set({ routes })
    return routes !== undefined
  }
  return {
    formations: savedFormations.read(),
    routes: savedRoutes.read(),
    saveFormation: (formation) => keepFormations((list) => [...list, formation]),
    saveRoute: (route) => keepRoutes((list) => [...list, route]),
    removeFormation: (id) => keepFormations((list) => list.filter((other) => other.id !== id)),
    removeRoute: (id) => keepRoutes((list) => list.filter((other) => other.id !== id)),
  }
})

savedFormations.watch((formations) => useLibrary.setState({ formations }))
savedRoutes.watch((routes) => useLibrary.setState({ routes }))
