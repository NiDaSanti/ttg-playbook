import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../../components/PageHeader/PageHeader'
import { PlayCard } from '../../components/PlayCard/PlayCard'
import ui from '../../components/ui/ui.module.css'
import { plays } from '../../data/plays'
import { useCustomPlays } from '../../store/customPlays'
import { draftToPlay } from '../../engine/draft'
import styles from './PlayList.module.css'

export function PlayList() {
  const drafts = useCustomPlays((state) => state.drafts)
  const sections = [
    { title: 'My Plays', plays: drafts.map(draftToPlay) },
    { title: 'Offense', plays: plays.filter((play) => play.category === 'offense') },
    { title: 'Defense', plays: plays.filter((play) => play.category === 'defense') },
  ].filter((section) => section.plays.length > 0)

  return (
    <>
      <PageHeader title="T.T.G" subtitle="Trained To Go">
        <Link className={`${ui.button} ${ui.primary}`} to="/plays/new">
          <Plus size={18} aria-hidden /> New play
        </Link>
      </PageHeader>
      <main className={styles.page}>
        {sections.map((section) => (
          <section key={section.title}>
            <h2 className={styles.heading}>
              {section.title} <span className={styles.count}>{section.plays.length}</span>
            </h2>
            <div className={styles.grid}>
              {section.plays.map((play) => (
                <PlayCard key={play.id} play={play} />
              ))}
            </div>
          </section>
        ))}
      </main>
    </>
  )
}
