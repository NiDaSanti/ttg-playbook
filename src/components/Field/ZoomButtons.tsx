import { ZoomIn, ZoomOut } from 'lucide-react'
import styles from './ZoomButtons.module.css'

type ZoomButtonsProps = {
  isZoomed: boolean
  canZoomIn: boolean
  zoomBy: (factor: number) => void
  className?: string
}

const STEP = 1.5

export function ZoomButtons({ isZoomed, canZoomIn, zoomBy, className = '' }: ZoomButtonsProps) {
  return (
    // A tap here is not a tap on the field.
    <div
      className={`${styles.buttons} ${className}`}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <button type="button" aria-label="Zoom out" disabled={!isZoomed} onClick={() => zoomBy(1 / STEP)}>
        <ZoomOut size={20} aria-hidden />
      </button>
      <button type="button" aria-label="Zoom in" disabled={!canZoomIn} onClick={() => zoomBy(STEP)}>
        <ZoomIn size={20} aria-hidden />
      </button>
    </div>
  )
}
