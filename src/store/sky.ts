import { isSky, type SkyShot } from '../components/Stage/camera'

const KEY = 'ttg-sky'

// The view from the sky they used last, so one tap brings it back.
export function findSky(): SkyShot {
  try {
    const shot = localStorage.getItem(KEY)
    return isSky(shot) ? shot : 'skycam'
  } catch {
    return 'skycam'
  }
}

export function keepSky(shot: SkyShot) {
  try {
    localStorage.setItem(KEY, shot)
  } catch {
    // It starts on Skycam next time.
  }
}
