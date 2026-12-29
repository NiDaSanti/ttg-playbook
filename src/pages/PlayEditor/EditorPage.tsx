import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { playsFor } from '../../data/book'
import { newDraft, playToDraft } from '../../engine/draft'
import { pairsOf } from '../../engine/matchmaking'
import { formatOf } from '../../engine/league'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'
import { dropUnfinished, findUnfinished } from '../../store/unfinished'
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
  // Work that was never saved, and whether the coach wants it back.
  const [unfinished, setUnfinished] = useState(() => (source ? undefined : findUnfinished(id, drafts)))
  const [isResumed, setIsResumed] = useState(false)
  // As it was when it was opened. Deleting it in another tab shouldn't close it here.
  const [first] = useState(() => drafts.find((option) => option.id === id))
  const opened = id === undefined ? blank : first?.id === id ? first : drafts.find((option) => option.id === id)
  const draft = opened && isResumed && unfinished ? unfinished : opened

  if (!draft) return <NotFound />

  return (
    <PlayEditor
      key={`${draft.id}${isResumed ? ' resumed' : ''}`}
      draft={draft}
      isUnsaved={isResumed}
      unfinished={isResumed ? undefined : unfinished}
      onResume={() => setIsResumed(true)}
      onForget={() => {
        if (unfinished) dropUnfinished(unfinished.id)
        setUnfinished(undefined)
      }}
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
