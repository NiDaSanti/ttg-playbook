import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '../components/PageHeader/PageHeader'
import ui from '../components/ui/ui.module.css'

export function NotFound() {
  return (
    <PageHeader
      start={
        <Link className={`${ui.iconButton} ${ui.plain}`} to="/" aria-label="Dashboard">
          <ArrowLeft aria-hidden />
        </Link>
      }
      title="Play not found"
      subtitle="It may be deleted, on another device, or for another team size."
    />
  )
}
