import { deflateSync, inflateSync, strFromU8, strToU8 } from 'three/examples/jsm/libs/fflate.module.js'
import { z } from 'zod'
import { draftToPlay } from '../engine/draft'
import { ELEVEN, formatOf } from '../engine/league'
import { draftSchema, type Draft } from '../types/draft'
import type { League } from '../types/league'
import { playSchema, type Play } from '../types/play'
import { playsFor } from './book'

// A play that fits in a link, so it can be sent without accounts or a server. Our own plays
// go by id, and a coach's drawing goes along whole. It sits after the # in the address,
// which browsers never send to the website.

// Longer than any real play. A link can be made by anyone, so it's checked like it was.
const LONGEST = 16000
// Bytes once it's unpacked. A tiny link can unpack to something huge.
const BIGGEST = 200_000
// More spots than anyone draws for one player. Thousands would lock up the phone that opens it.
const MOST_POINTS = 60
const LONGEST_NAME = 100
const sentDraft = draftSchema.refine(
  ({ name, players }) =>
    name.length <= LONGEST_NAME &&
    players.length > 0 &&
    players.length <= 24 &&
    players.every(
      ({ label, points, option, gets = [] }) =>
        label.length <= LONGEST_NAME && points.length <= MOST_POINTS && (option?.points.length ?? 0) <= MOST_POINTS && gets.length <= MOST_POINTS,
    ),
)
// 'own' is the other team in the same drawing.
const opponentSchema = z.union([z.object({ id: z.string() }), z.object({ draft: sentDraft }), z.literal('own')])
const linkSchema = z.object({
  v: z.literal(1),
  size: z.number().int(),
  format: z.string().optional(),
  play: z.union([z.object({ id: z.string() }), z.object({ draft: sentDraft })]),
  vs: opponentSchema.optional(),
})
type Link = z.infer<typeof linkSchema>

export type Sent = { play: Play; opponent?: Play; league?: League }

// Only what's needed to run it. A coach's own notes about the play stay home.
const trim = (draft: Draft): Draft => {
  const sent = { ...draft, id: 'sent', description: '' }
  delete sent.goodOn
  delete sent.notes
  delete sent.savedAt
  return sent
}

export function packLink(play: Play, opponent: Play | undefined, drafts: Draft[], { playersPerSide, format }: Pick<League, 'playersPerSide' | 'format'>): string {
  const refer = ({ id }: Play) => {
    const draft = drafts.find((other) => other.id === id)
    return draft ? { draft: trim(draft) } : { id }
  }
  const link: Link = {
    v: 1,
    size: playersPerSide,
    format,
    play: refer(play),
    vs: opponent && (opponent.id === play.id ? 'own' : refer(opponent)),
  }
  const bytes = deflateSync(strToU8(JSON.stringify(link)), { level: 9 })
  return btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

function unpack(bytes: Uint8Array): string {
  // Anything past the end of this is dropped, so it can't fill up the memory.
  const room = new Uint8Array(BIGGEST)
  const out = inflateSync(bytes, { out: room })
  if (out.length >= BIGGEST) throw new Error('Too big')
  return strFromU8(out)
}

// Undefined when the link is broken, too big, cut short, or for a play this version doesn't have.
export function openLink(code: string): Sent | undefined {
  if (!code || code.length > LONGEST) return undefined
  try {
    const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (letter) => letter.charCodeAt(0))
    const { size, format, play: sent, vs } = linkSchema.parse(JSON.parse(unpack(bytes)))
    const find = (one: { id: string } | { draft: Draft }) =>
      'draft' in one ? playSchema.parse(draftToPlay(one.draft)) : playsFor(size, [], format).find(({ id }) => id === one.id)
    const play = find(sent)
    if (!play) return undefined
    const other = play.category === 'offense' ? 'defense' : 'offense'
    const found = vs === 'own' ? { ...play, category: other, name: 'the other team' } as const : vs && find(vs)
    const opponent = found && found.category === other && play.category !== 'special-teams' ? found : undefined
    const league = formatOf({ playersPerSide: play.teamSize ?? ELEVEN, fieldWidth: play.fieldWidth ?? 53.3, format })?.league
    return { play, opponent, league }
  } catch {
    return undefined
  }
}
