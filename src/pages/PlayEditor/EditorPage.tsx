import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { newDraft } from '../../engine/draft'
import { useCustomPlays } from '../../store/customPlays'
import { NotFound } from '../NotFound'
import { PlayEditor } from './PlayEditor'

// crypto.randomUUID is missing when a phone opens the dev server over plain http.
function newId() {
  return `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
}

// Handles both /plays/new and /plays/:id/edit.
export function EditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { drafts, save } = useCustomPlays()
  const [blank] = useState(() => newDraft(newId()))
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
