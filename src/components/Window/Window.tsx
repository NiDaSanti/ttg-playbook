import { Minus, Square } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import styles from './Window.module.css'

type WindowProps = {
  title: string
  // Beside the title, like how many plays there are.
  note?: string
  className?: string
  children: ReactNode
}

// A part of the desktop with a title bar. It can be rolled up out of the way.
export function Window({ title, note, className = '', children }: WindowProps) {
  const [isOpen, setOpen] = useState(true)
  const Icon = isOpen ? Minus : Square
  return (
    <section className={`${styles.window} ${className}`} aria-label={title}>
      <div className={styles.bar}>
        <h2 className={styles.title}>{title}</h2>
        {note && <p className={styles.note}>{note}</p>}
        <button
          type="button"
          className={styles.roll}
          aria-label={`${isOpen ? 'Minimize' : 'Open'} ${title}`}
          aria-expanded={isOpen}
          onClick={() => setOpen(!isOpen)}
        >
          <Icon size={13} strokeWidth={3} aria-hidden />
        </button>
      </div>
      <div className={styles.body} hidden={!isOpen}>
        {children}
      </div>
    </section>
  )
}
