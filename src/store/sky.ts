import { isSky, type SkyShot } from '../components/Stage/camera'
import { disk } from '../storage/disk'

// The view from the sky they used last, so one tap brings it back.
export function findSky(): SkyShot {
  const shot = disk.read('sky')
  return isSky(shot) ? shot : 'skycam'
}

// If the browser won't keep it, it starts on Skycam next time.
export function keepSky(shot: SkyShot) {
  disk.write('sky', shot)
}
