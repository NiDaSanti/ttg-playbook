import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { playsFor } from '../../data/book'
import { newDraft, playToDraft } from '../../engine/draft'
import { pairsOf } from '../../engine/matchmaking'
import { formatOf } from '../../engine/league'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { categorySchema } from '../../types/play'
import { newId } from '../../utils/newId'
import { NotFound } from '../NotFound'
import { PlayEditor } from './PlayEditor'

// Handles both /plays/new and /plays/:id/edit. /plays/new?from=slant starts from a copy.
export function EditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { drafts, save } = useCustomPlays()
  const change = useLeague((state) => state.change)
  // The kind of play to start with comes from the page the coach was on.
  const [params] = useSearchParams()
  const league = useLeague((state) => state.league)
  const source = playsFor(league.playersPerSide, [], league.format).find((play) => play.id === params.get('from'))
  const [blank] = useState(() =>
    source
      ? { ...playToDraft(source, newId('custom')), format: league.format }
      : newDraft(
          newId('custom'),
          league,
          categorySchema.safeParse(params.get('side')).data,
        ),
  )
  const draft = id === undefined ? blank : drafts.find((option) => option.id === id)

  if (!draft) return <NotFound />

  return (
    <PlayEditor
      key={draft.id}
      draft={draft}
      onSave={save}
      onSaved={(saved) => {
        // The playbook shows one kind of football at a time, so it follows the play.
        const format = formatOf({ playersPerSide: saved.teamSize, fieldWidth: saved.fieldWidth, format: saved.format })
        if (saved.format !== draft.format || saved.teamSize !== league.playersPerSide) {
          change(format?.league ?? { playersPerSide: saved.teamSize, fieldWidth: saved.fieldWidth })
        }
        // With matchups set, the play opens running them.
        const isMatched = saved.category !== 'special-teams' && pairsOf(saved.players).length > 0
        navigate(`/plays/${draft.id}${isMatched ? `?vs=${draft.id}` : ''}`, { replace: true })
      }}
      onClose={() => navigate(`/plays${id ?? source ? `/${id ?? source?.id}` : ''}`, { replace: true })}
    />
  )
}
