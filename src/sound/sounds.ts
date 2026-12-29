// The sounds of the app's buttons, made from scratch, so there's nothing to download.
// Works on any audio context, so sounds can also be measured without playing them.

// A click goes to another page. A tick is for everything else you press.
export type SoundName = 'click' | 'tick'

const NOISE_SECONDS = 0.5

export function makeSounds(context: BaseAudioContext, out: AudioNode) {
  const noise = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  // Full right away, then gone after `fall` seconds.
  function shape(at: number, loud: number, fall: number) {
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.001)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.001 + fall)
    gain.connect(out)
    return gain
  }

  // The snap of something small and hard.
  function snap(at: number, tone: number, loud: number, fall: number) {
    const source = context.createBufferSource()
    source.buffer = noise
    const filter = context.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = tone
    filter.Q.value = 1.6
    source.connect(filter).connect(shape(at, loud, fall))
    source.start(at, Math.random() * (NOISE_SECONDS - 0.1))
    source.stop(at + fall + 0.02)
  }

  // The body under it.
  function knock(at: number, from: number, to: number, loud: number, fall: number) {
    const tone = context.createOscillator()
    tone.frequency.setValueAtTime(from, at)
    tone.frequency.exponentialRampToValueAtTime(to, at + fall)
    tone.connect(shape(at, loud, fall))
    tone.start(at)
    tone.stop(at + fall + 0.02)
  }

  return (name: SoundName) => {
    const now = context.currentTime
    if (name === 'click') {
      // Down and back up, like a mouse button.
      snap(now, 1900, 0.75, 0.018)
      knock(now, 420, 170, 0.3, 0.035)
      snap(now + 0.045, 3000, 0.35, 0.012)
    } else {
      snap(now, 3800, 0.45, 0.01)
      knock(now, 1500, 900, 0.09, 0.014)
    }
  }
}
