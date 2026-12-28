import { Maximize, Minimize } from 'lucide-react'
import { useFullView } from '../store/fullView'
import ui from './ui/ui.module.css'

export function FullViewButton({ className = '' }: { className?: string }) {
  const { isFull, toggle } = useFullView()
  const Icon = isFull ? Minimize : Maximize
  return (
    <button
      type="button"
      className={`${ui.iconButton} ${className}`}
      aria-label={isFull ? 'Leave full view' : 'Full view'}
      onClick={toggle}
    >
      <Icon size={19} aria-hidden />
    </button>
  )
}
