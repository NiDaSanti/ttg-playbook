import { toTransform } from '../../engine/coords'
import type { FieldNote as Note } from '../../types/play'
import styles from './FieldNote.module.css'

// Letters on a line, and yards between lines.
const LONG = 18
const LINE = 1.45

function linesOf(text: string): string[] {
  return text.split(/\s+/).reduce<string[]>((lines, word) => {
    const last = lines.at(-1)
    if (last === undefined || last.length + word.length >= LONG) return [...lines, word]
    return [...lines.slice(0, -1), `${last} ${word}`]
  }, [])
}

// Something the coach wrote on the field.
export function FieldNote({ note }: { note: Note }) {
  const lines = linesOf(note.text.trim() || 'New note')
  const width = Math.max(...lines.map(({ length }) => length)) * 0.66 + 1.3
  const height = lines.length * LINE + 0.7
  return (
    <g transform={toTransform(note)} data-note={note.id}>
      <rect className={styles.card} x={-width / 2} y={-height / 2} width={width} height={height} rx={0.4} />
      {lines.map((line, i) => (
        <text key={i} className={styles.text} y={(i - (lines.length - 1) / 2) * LINE}>
          {line}
        </text>
      ))}
    </g>
  )
}
