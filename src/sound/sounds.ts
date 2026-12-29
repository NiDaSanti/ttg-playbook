// Every sound, made from scratch with noise and tones, so there's nothing to download.
// Works on any audio context, so sounds can also be measured without playing them.

export type SoundName = 'snap' | 'pads' | 'handoff' | 'throw' | 'catch' | 'drop' | 'step' | 'hit' | 'whistle' | 'cheer' | 'groan'

export type Options = {
  // Seconds from now.
  wait?: number
  // From -1 on the left to 1 on the right.
  side?: number
  // How long the ball is in the air, for a throw.
  long?: number
  // How fast the play runs. Slow motion sounds lower and longer.
  speed?: number
  // 0 to 1.
  strength?: number
}

const NOISE_SECONDS = 2

export function makeSounds(context: BaseAudioContext, out: AudioNode) {
  const noise = context.createBuffer(1, context.sampleRate * NOISE_SECONDS, context.sampleRate)
  const samples = noise.getChannelData(0)
  for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1

  function play(name: SoundName, { wait = 0, side = 0, long = 0.8, speed = 1, strength = 1 }: Options = {}) {
    const start = context.currentTime + wait
    const stretch = 1 / Math.sqrt(speed)
    const pitch = Math.max(0.55, Math.min(1.15, speed ** 0.4))
    const pan = context.createStereoPanner()
    pan.pan.value = Math.max(-1, Math.min(1, side)) * 0.6
    pan.connect(out)

    // Up to full in `rise` seconds, then gone after `fall` more.
    const shape = (at: number, loud: number, rise: number, fall: number) => {
      const gain = context.createGain()
      gain.gain.setValueAtTime(0.0001, at)
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, loud * strength), at + rise)
      gain.gain.exponentialRampToValueAtTime(0.0001, at + rise + fall)
      gain.connect(pan)
      return gain
    }
    // A slap or a rush of air. `tones` is the pitch it goes through on the way.
    const air = (type: BiquadFilterType, tones: number[], sharp: number, loud: number, rise: number, fall: number, later = 0) => {
      const at = start + later * stretch
      const [up, down] = [rise * stretch, fall * stretch]
      const source = context.createBufferSource()
      source.buffer = noise
      source.loop = true
      const filter = context.createBiquadFilter()
      filter.type = type
      filter.Q.value = sharp
      filter.frequency.setValueAtTime(tones[0] * pitch, at)
      tones.slice(1).forEach((tone, i) => filter.frequency.linearRampToValueAtTime(tone * pitch, at + ((up + down) * (i + 1)) / (tones.length - 1)))
      source.connect(filter).connect(shape(at, loud, up, down))
      source.start(at, Math.random() * NOISE_SECONDS)
      source.stop(at + up + down + 0.02)
    }
    // Something heavy landing.
    const thump = (from: number, to: number, loud: number, fall: number, later = 0) => {
      const at = start + later * stretch
      const down = fall * stretch
      const tone = context.createOscillator()
      tone.frequency.setValueAtTime(from * pitch, at)
      tone.frequency.exponentialRampToValueAtTime(to * pitch, at + down)
      tone.connect(shape(at, loud, 0.003, down))
      tone.start(at)
      tone.stop(at + down + 0.02)
    }

    if (name === 'snap') {
      air('bandpass', [1900], 1.2, 0.5, 0.002, 0.06)
      thump(190, 90, 0.4, 0.09)
    } else if (name === 'pads') {
      air('bandpass', [900 + Math.random() * 700], 1.4, 0.5, 0.002, 0.08)
      thump(150, 60, 0.35, 0.11)
    } else if (name === 'handoff') {
      air('lowpass', [700], 0.7, 0.35, 0.01, 0.09)
      thump(120, 70, 0.22, 0.08)
    } else if (name === 'throw') {
      air('bandpass', [1500, 700], 0.9, 0.35, 0.03, 0.14)
      // The ball going through the air. `long` already counts the speed.
      const each = long / stretch
      air('bandpass', [450, 1100, 600], 2.2, 0.22, each * 0.45, each * 0.55)
    } else if (name === 'catch') {
      air('bandpass', [1300], 0.9, 0.8, 0.002, 0.05)
      thump(270, 120, 0.5, 0.08)
    } else if (name === 'drop') {
      thump(150, 60, 0.4, 0.12)
      air('lowpass', [900], 0.7, 0.25, 0.004, 0.1)
      thump(130, 60, 0.2, 0.1, 0.32)
    } else if (name === 'step') {
      thump(95, 48, 0.22, 0.06)
      air('highpass', [2600], 0.5, 0.05, 0.004, 0.05)
    } else if (name === 'hit') {
      thump(120, 36, 0.95, 0.36)
      air('lowpass', [2200, 500], 0.7, 0.7, 0.002, 0.2)
      air('bandpass', [1500], 1.4, 0.5, 0.002, 0.06, 0.035)
      // Then the ground.
      thump(80, 34, 0.5, 0.28, 0.4)
      air('lowpass', [700], 0.7, 0.25, 0.01, 0.16, 0.4)
    } else if (name === 'whistle') {
      const loud = shape(start, 0.13, 0.02, 0.5)
      const flutter = context.createGain()
      flutter.gain.value = 0.6
      flutter.connect(loud)
      // The pea rattling around inside.
      const pea = context.createOscillator()
      pea.frequency.value = 42
      const depth = context.createGain()
      depth.gain.value = 0.4
      pea.connect(depth).connect(flutter.gain)
      const tones = [2850, 3010].map((tone) => {
        const source = context.createOscillator()
        source.frequency.value = tone
        source.connect(flutter)
        return source
      })
      for (const source of [pea, ...tones]) {
        source.start(start)
        source.stop(start + 0.56)
      }
    } else if (name === 'cheer') {
      air('bandpass', [700, 1300, 1000], 0.6, 0.62, 0.35, 3.2)
      air('bandpass', [1800, 2400, 2000], 1.2, 0.24, 0.5, 2.4)
    } else {
      air('bandpass', [650, 480, 300], 1.1, 0.55, 0.25, 1.9)
    }
  }

  // The stadium, quietly, for as long as the play runs. Gives back how to stop it.
  function crowd(): () => void {
    const now = context.currentTime
    const loud = context.createGain()
    loud.gain.setValueAtTime(0.0001, now)
    loud.gain.exponentialRampToValueAtTime(0.09, now + 0.5)
    loud.connect(out)
    const sources = [[420, 0.93], [950, 1.07]].map(([tone, rate]) => {
      const source = context.createBufferSource()
      source.buffer = noise
      source.loop = true
      // Two different lengths, so you never hear it repeat.
      source.playbackRate.value = rate
      const filter = context.createBiquadFilter()
      filter.type = 'bandpass'
      filter.frequency.value = tone
      filter.Q.value = 0.7
      source.connect(filter).connect(loud)
      source.start(now)
      return source
    })
    return () => {
      const at = context.currentTime
      loud.gain.cancelScheduledValues(at)
      loud.gain.setTargetAtTime(0, at, 0.18)
      for (const source of sources) source.stop(at + 1.2)
    }
  }

  return { play, crowd }
}
