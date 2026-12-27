import { ArrowLeft, ClipboardPen, Pencil, Trash2 } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayInfo } from '../../components/PlayInfo/PlayInfo'
import ui from '../../components/ui/ui.module.css'
import { plays } from '../../data/plays'
import { draftToPlay } from '../../engine/draft'
import { useCustomPlays } from '../../store/customPlays'
import { NotFound } from '../NotFound'
import { PlayViewer } from './PlayViewer'

export function PlayPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { drafts, remove } = useCustomPlays()
  const draft = drafts.find((option) => option.id === id)
  const play = useMemo(
    () => (draft ? draftToPlay(draft) : plays.find((option) => option.id === id)),
    [draft, id],
  )

  if (!play) return <NotFound />

  function handleDelete() {
    if (!draft || !window.confirm(`Delete "${draft.name}"? This can't be undone.`)) return
    if (remove(draft.id)) navigate('/plays', { replace: true })
    else window.alert("Your browser wouldn't delete the play.")
  }

  return (
    <>
      <PageHeader
        start={
          <Link className={`${ui.iconButton} ${ui.plain}`} to={`/plays?side=${play.category === 'defense' ? 'defense' : 'offense'}`} aria-label="All plays">
            <ArrowLeft aria-hidden />
          </Link>
        }
        title={play.name}
        subtitle={play.category === 'defense' ? 'Defense' : 'Offense'}
        info={<PlayInfo play={play} />}
      >
        <Link className={ui.iconButton} to={`/game-day?log=${play.id}`} aria-label="Log result">
          <ClipboardPen size={20} aria-hidden />
        </Link>
        {draft && (
          <>
            <Link className={ui.iconButton} to={`/plays/${draft.id}/edit`} aria-label="Edit play">
              <Pencil size={20} aria-hidden />
            </Link>
            <button
              type="button"
              className={ui.iconButton}
              aria-label="Delete play"
              onClick={handleDelete}
            >
              <Trash2 size={20} aria-hidden />
            </button>
          </>
        )}
      </PageHeader>
      <main>
        <PlayViewer key={play.id} play={play} showBothSides={draft !== undefined} />
      </main>
    </>
  )
}
