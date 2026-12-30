import { CONCEPTS, runConcept } from '../engine/concepts'
import { draftToPlay, flipPlayers, newDraft } from '../engine/draft'
import { ELEVEN, FORMATS } from '../engine/league'
import type { Draft } from '../types/draft'
import type { Play, Side } from '../types/play'
import { CALLS, callToFormation } from './calls'
import { CATALOG } from './catalog'
import { specialDraft, specialsFor, type Special } from './specials'
import { formationsFor, lineUpIn, type Formation } from './formations'

type Kind = Pick<Draft, 'teamSize' | 'fieldWidth' | 'format'>

export const isFlag = (format?: string) => format === 'flag-5' || format === 'flag-7' || format === 'passing'

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, '-')

// Deeper than this, a zone is there to stop long passes.
const DEEP = 12
const COUNT = ['Nobody', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven']

// A defense in a sentence or two, with its kind and when to call it.
function aboutDefense({ name, players }: Formation): Pick<Play, 'kind' | 'description' | 'goodOn'> {
  const rushing = players.filter(({ job }) => job === 'rush').length
  const deep = players.filter(({ zone }) => zone && zone.y >= DEEP).length
  const isMan = players.some(({ job }) => job === 'man')
  const kind = name.includes('Blitz') ? 'blitz' : /Goal Line|Bear|^[56]-/.test(name) ? 'front' : 'coverage'
  return {
    kind,
    description: `${COUNT[rushing]} rush${rushing > 1 ? '' : 'es'}. ${isMan ? 'Man' : 'Zone'} coverage, with ${COUNT[deep].toLowerCase()} deep.`,
    goodOn:
      kind === 'blitz' ? ['medium', 'long']
      : kind === 'front' ? ['short', 'red-zone']
      : isMan ? ['short', 'medium']
      : deep >= 4 ? ['long']
      : deep === 3 ? ['first', 'long']
      : ['first', 'medium'],
  }
}

function build(kind: Kind, formation: Formation, conceptName?: string, isFlipped = false): Play {
  const { teamSize, fieldWidth, format } = kind
  const concept = CONCEPTS.find(({ name }) => name === conceptName)
  const lined = lineUpIn([], formation, fieldWidth)
  const players = concept ? runConcept(lined, concept, fieldWidth, isFlag(format)) : lined
  // The tush push is a formation and a play, and it only needs saying once.
  const name = [formation.name, isFlipped && 'Left', concept?.name !== formation.name && concept?.name].filter(Boolean).join(' ')
  const play = draftToPlay({
    ...newDraft(`${format ?? 'own'}-${teamSize}-${slug(name)}`, { playersPerSide: teamSize, fieldWidth, format, firstDown: 10 }, formation.side),
    name,
    players: isFlipped ? flipPlayers(players, fieldWidth) : players,
  })
  return concept
    ? { ...play, kind: concept.run ? 'run' : concept.back === 'fake' || concept.back === 'boot' ? 'play-action' : 'pass', description: concept.how, goodOn: concept.goodOn }
    : { ...play, ...aboutDefense(formation) }
}

function buildSpecial(kind: Kind, special: Special): Play {
  const draft = specialDraft(special, kind, `${kind.format ?? 'own'}-${kind.teamSize}-${slug(special.name)}`)
  return { ...draftToPlay(draft), kind: 'kick' }
}

const PASSES = ['Slants', 'Mesh', 'Smash', 'Flood', 'Four Verts', 'Curl-Flat']
const RUNS = ['Dive', 'Sweep', 'Jet Sweep']

// What a side is likely to see from the other team: every defense, or a mix of offenses.
export function looksFor(side: Side, kind: Kind): Play[] {
  const formations = formationsFor(side, kind)
  if (side === 'defense') return formations.map((formation) => build(kind, formation))
  if (formations.length === 0) return []
  const passes = PASSES.map((concept, i) => build(kind, formations[i % formations.length], concept))
  const runs = RUNS.flatMap((concept) => {
    const formation = formations.find(({ players }) => players.some(({ group }) => group === (concept === 'Jet Sweep' ? 'WR' : 'RB')))
    return formation ? [build(kind, formation, concept)] : []
  })
  return [...passes, ...runs]
}

const LEFT = ' Left'

// The plays built in for a kind of football. For 11 players, they add to the ones drawn by hand.
const made = new Map<string, Play[]>()
export function startersFor(teamSize: number, formatId?: string): Play[] {
  const sameSize = FORMATS.filter(({ league }) => league.playersPerSide === teamSize)
  const format = sameSize.find(({ id }) => id === formatId) ?? sameSize[0]
  if (!format) return []
  const key = format.id
  const ready = made.get(key)
  if (ready) return ready
  const kind = { teamSize, fieldWidth: format.league.fieldWidth, format: teamSize === ELEVEN ? undefined : format.id }
  const formations = formationsFor('offense', kind)
  // Every 11-player game shares some, then has its own.
  const listed = [...(teamSize === ELEVEN ? CATALOG.eleven : []), ...CATALOG[key]]
  const offense = listed.map(([name, concept]) => {
    const isFlipped = name.endsWith(LEFT)
    const formation = formations.find((option) => option.name === (isFlipped ? name.slice(0, -LEFT.length) : name))
    if (!formation) throw new Error(`No ${name} formation for ${format.name}`)
    return build(kind, formation, concept, isFlipped)
  })
  // Defenses read from a hand-drawn play are in the playbook already.
  const defense = formationsFor('defense', kind)
    .filter(({ playId }) => !playId)
    .map((formation) => build(kind, formation))
  const calls = CALLS[key].map((call) => build(kind, callToFormation(call, teamSize, format.id)))
  const plays = [...offense, ...defense, ...calls, ...specialsFor({ teamSize, format: format.id }).map((special) => buildSpecial(kind, special))]
  made.set(key, plays)
  return plays
}
