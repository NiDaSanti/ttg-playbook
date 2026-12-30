// The sounds of the app's buttons, made from scratch, so there's nothing to download.
// Works on any audio context, so sounds can also be measured without playing them.

// A catch is for most buttons. Pads hit when you go to another page, a whistle starts a play, and
// a kick is a play being saved.
export type SoundName = 'catch' | 'pads' | 'whistle' | 'kick'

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

  // A referee's whistle: two notes close together, shaking because of the pea inside.
  function whistle(at: number, loud: number, long: number) {
    const gain = context.createGain()
    gain.gain.setValueAtTime(0.0001, at)
    gain.gain.exponentialRampToValueAtTime(loud, at + 0.02)
    gain.gain.setValueAtTime(loud, at + long - 0.05)
    gain.gain.exponentialRampToValueAtTime(0.0001, at + long)
    gain.connect(out)
    const pea = context.createOscillator()
    pea.frequency.value = 38
    const shake = context.createGain()
    shake.gain.value = 110
    pea.connect(shake)
    const notes = [2350, 2780].map((pitch) => {
      const note = context.createOscillator()
      note.frequency.value = pitch
      shake.connect(note.frequency)
      note.connect(gain)
      return note
    })
    for (const one of [pea, ...notes]) {
      one.start(at)
      one.stop(at + long + 0.02)
    }
  }

  return (name: SoundName) => {
    const now = context.currentTime
    // No two catches sound quite the same.
    const vary = 0.92 + Math.random() * 0.16
    if (name === 'catch') {
      // Leather into hands: a slap, and the second hand closing on it.
      snap(now, 1250 * vary, 0.75, 0.028)
      knock(now, 270 * vary, 120, 0.34, 0.05)
      snap(now + 0.026, 800 * vary, 0.3, 0.03)
    } else if (name === 'pads') {
      // Hard shells, with the weight of two players under them.
      snap(now, 2100 * vary, 0.7, 0.022)
      snap(now + 0.012, 950 * vary, 0.6, 0.05)
      knock(now, 190 * vary, 62, 0.6, 0.12)
    } else if (name === 'whistle') whistle(now, 0.075, 0.26)
    else {
      // A foot through the ball.
      snap(now, 620, 0.7, 0.04)
      knock(now, 165, 48, 0.75, 0.17)
    }
  }
}
