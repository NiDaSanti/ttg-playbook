import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { newDraft } from '../../engine/draft'
import { useCustomPlays } from '../../store/customPlays'
import { newId } from '../../utils/newId'
import { NotFound } from '../NotFound'
import { PlayEditor } from './PlayEditor'

// Handles both /plays/new and /plays/:id/edit.
export function EditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { drafts, save } = useCustomPlays()
  const [blank] = useState(() => newDraft(newId('custom')))
  const draft = id === undefined ? blank : drafts.find((option) => option.id === id)

  if (!draft) return <NotFound />

  return (
    <PlayEditor
      key={draft.id}
      draft={draft}
      onSave={save}
      onSaved={() => navigate(`/plays/${draft.id}`, { replace: true })}
      onClose={() => navigate(id === undefined ? '/plays' : `/plays/${id}`, { replace: true })}
    />
  )
}
