import { Volume2, VolumeX } from 'lucide-react'
import { useSound } from '../../store/sound'
import ui from '../ui/ui.module.css'
import styles from './SoundButton.module.css'

// Sound on or off, for the whole app.
export function SoundButton({ className = '' }: { className?: string }) {
  const { isOn, choose } = useSound()
  return (
    <button type="button" className={`${ui.iconButton} ${styles.sound} ${className}`} aria-label="Sound" aria-pressed={isOn} onClick={() => choose(!isOn)}>
      {isOn ? <Volume2 size={19} aria-hidden /> : <VolumeX size={19} aria-hidden />}
    </button>
  )
}
