import * as THREE from 'three'
import { FIELD_WIDTH } from '../../engine/coords'
import type { Position } from '../../types/play'

// Football y points downfield, and three.js looks down -z. The middle of the line of
// scrimmage is 0.
export function toScene({ x, y }: Position, fieldWidth = FIELD_WIDTH, height = 0): THREE.Vector3 {
  return new THREE.Vector3(x - fieldWidth / 2, height, -y)
}

// A night game for the Future look, and a day game for Classic.
export type Setting = {
  isDay: boolean
  offense: string
  defense: string
  grass: [string, string]
  line: string
  sky: [top: string, low: string]
  fog: string
  seats: string
  edge: string
  // How much light players give off themselves.
  glow: number
}

const NIGHT: Setting = {
  isDay: false, offense: '#ff7a1a', defense: '#35c8ff', grass: ['#124a38', '#0d3b2d'], line: '#d6fff0',
  sky: ['#03060c', '#0d2233'], fog: '#081520', seats: '#0c1a26', edge: '#ff7a1a', glow: 0.5,
}
const DAY: Setting = {
  isDay: true, offense: '#f2590c', defense: '#1550c8', grass: ['#47945a', '#3f8850'], line: '#ffffff',
  sky: ['#4f9fe0', '#cfe9fa'], fog: '#bfe0f2', seats: '#7f9db5', edge: '#f2590c', glow: 0.12,
}

export const settingNow = (): Setting => (document.documentElement.dataset.look === 'classic' ? DAY : NIGHT)

// Frees everything a part of the scene was made of.
export function disposeOf(part: THREE.Object3D) {
  part.traverse((object) => {
    if (!(object instanceof THREE.Mesh || object instanceof THREE.Sprite)) return
    object.geometry.dispose()
    for (const material of [object.material].flat() as THREE.Material[]) {
      if ('map' in material) (material.map as THREE.Texture | null)?.dispose()
      material.dispose()
    }
  })
}
