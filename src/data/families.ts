import type { Category, Play } from '../types/play'

// The folders in the playbook. Each play goes in one, by what it's for, so a coach looks
// through a few plays at a time and not all of them.
export type Family = {
  id: string
  title: string
  about: string
  category: Category
  // The heading its folder is under.
  shelf: string
}

// In the order they come in the book.
const BUILT_IN = [
  { id: 'inside-runs', title: 'Inside runs', about: 'Straight ahead for tough yards', category: 'offense', shelf: 'Run it' },
  { id: 'outside-runs', title: 'Outside runs', about: 'Get to the edge and turn up', category: 'offense', shelf: 'Run it' },
  { id: 'misdirection', title: 'Misdirection', about: 'Start one way, go the other', category: 'offense', shelf: 'Run it' },
  { id: 'qb-runs', title: 'Quarterback runs', about: 'The quarterback can keep it', category: 'offense', shelf: 'Run it' },
  { id: 'play-action', title: 'Play action', about: 'Fake the run, then throw', category: 'offense', shelf: 'Throw it' },
  { id: 'quick-passes', title: 'Quick passes', about: 'Out fast, before the rush gets there', category: 'offense', shelf: 'Throw it' },
  { id: 'middle-passes', title: 'Medium passes', about: 'Two or three depths to choose from', category: 'offense', shelf: 'Throw it' },
  { id: 'deep-passes', title: 'Deep passes', about: 'Takes time, gains a lot', category: 'offense', shelf: 'Throw it' },
  { id: 'linebacker-blitzes', title: 'Linebacker blitzes', about: 'Extra rush up the middle or off the edge', category: 'defense', shelf: 'Bring pressure' },
  { id: 'secondary-blitzes', title: 'Corner and safety blitzes', about: 'Rush from where nobody is looking', category: 'defense', shelf: 'Bring pressure' },
  { id: 'fronts', title: 'Run stoppers', about: 'Crowd the line for short yardage', category: 'defense', shelf: 'Bring pressure' },
  { id: 'man', title: 'Man coverage', about: 'Everybody takes a receiver', category: 'defense', shelf: 'Cover them' },
  { id: 'two-deep', title: 'Zone, one or two deep', about: 'More defenders underneath', category: 'defense', shelf: 'Cover them' },
  { id: 'three-deep', title: 'Zone, three deep', about: 'Safe against most long passes', category: 'defense', shelf: 'Cover them' },
  { id: 'four-deep', title: 'Zone, four or more deep', about: 'Nothing gets behind you', category: 'defense', shelf: 'Cover them' },
  { id: 'kickoffs', title: 'Kickoffs', about: 'Kick it, return it, or get it back', category: 'special-teams', shelf: 'Kicking game' },
  { id: 'punts', title: 'Punts', about: 'Punts, returns, blocks and fakes', category: 'special-teams', shelf: 'Kicking game' },
  { id: 'field-goals', title: 'Field goals', about: 'Kick it, block it or fake it', category: 'special-teams', shelf: 'Kicking game' },
] as const satisfies Family[]

type BuiltInId = (typeof BUILT_IN)[number]['id']

const YOURS: Record<Category, Family> = {
  offense: { id: 'my-offense', title: 'My offense', about: 'Plays you drew', category: 'offense', shelf: 'Yours' },
  defense: { id: 'my-defense', title: 'My defense', about: 'Plays you drew', category: 'defense', shelf: 'Yours' },
  'special-teams': { id: 'my-special-teams', title: 'My special teams', about: 'Plays you drew', category: 'special-teams', shelf: 'Yours' },
}

export const FAMILIES: Family[] = [...BUILT_IN, ...Object.values(YOURS)]

// Built-in plays are named for the formation, then the idea: "Trips Left Dagger".
const RUNS: [RegExp, BuiltInId][] = [
  [/(Keeper|Read)$/, 'qb-runs'],
  [/(Counter|Reverse)$/, 'misdirection'],
  [/(Sweep|Off Tackle)$/, 'outside-runs'],
  [/(Dive|Inside Zone|Power|Push)$/, 'inside-runs'],
]
const PASSES: [RegExp, BuiltInId][] = [
  [/(Slants?|Hitches|Stick|Quick Outs|Snag|Screen)$/, 'quick-passes'],
  [/(Mesh|Curl-Flat|Smash|Levels|Drive|Flood)$/, 'middle-passes'],
  [/(Four Verts|Dagger|Mills|Scissors|Comebacks|Wheel)$/, 'deep-passes'],
]
const KICKS: [RegExp, BuiltInId][] = [
  [/Punt/, 'punts'],
  [/Field Goal/, 'field-goals'],
  [/Kick/, 'kickoffs'],
]

const named = (rules: [RegExp, BuiltInId][], { name }: Play) => rules.find(([words]) => words.test(name))?.[1]

// Deeper than this, a zone is there to stop long passes.
const DEEP = 12

function coverageOf({ name, players }: Play): BuiltInId {
  const defense = players.filter(({ side }) => side === 'defense')
  if (defense.some(({ covers }) => covers === 'man')) return 'man'
  // The middle linebacker drops deep in this one, but coaches still call it a two deep.
  if (name.includes('Tampa 2')) return 'two-deep'
  const deep = defense.filter(({ covers }) => typeof covers === 'object' && covers.y >= DEEP).length
  return deep >= 4 ? 'four-deep' : deep === 3 ? 'three-deep' : 'two-deep'
}

function blitzOf({ players, rushers = [] }: Play): BuiltInId {
  const isBack = players.some(({ id, group }) => group === 'DB' && rushers.includes(id))
  return isBack ? 'secondary-blitzes' : 'linebacker-blitzes'
}

function idOf(play: Play): BuiltInId | undefined {
  switch (play.kind) {
    case 'run': return named(RUNS, play)
    case 'pass': return named(PASSES, play)
    case 'kick': return named(KICKS, play)
    case 'play-action': return 'play-action'
    case 'front': return 'fronts'
    case 'blitz': return blitzOf(play)
    case 'coverage': return coverageOf(play)
    // A play a coach drew has no kind.
    case undefined: return undefined
  }
}

// Undefined only if a play was added with a name nothing here knows. A test checks for that.
export function findFamily(play: Play): Family | undefined {
  if (!play.kind) return YOURS[play.category]
  const id = idOf(play)
  return BUILT_IN.find((family) => family.id === id)
}

// Still puts a play in a folder on its own side, so it can't get lost.
export const familyOf = (play: Play): Family =>
  findFamily(play) ?? BUILT_IN.find(({ category }) => category === play.category) ?? YOURS[play.category]

const place = (play: Play) => FAMILIES.indexOf(familyOf(play))

// Keeps each family together, and otherwise leaves the order alone.
export const byFamily = (a: Play, b: Play) => place(a) - place(b)

// Plays with every word typed, in the name or the folder's name.
export function findPlays(plays: Play[], typed: string): Play[] {
  const words = typed.toLowerCase().split(/\s+/).filter(Boolean)
  return plays.filter((play) => {
    const { title, shelf } = familyOf(play)
    const text = `${play.name} ${title} ${shelf}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}
