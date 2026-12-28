import * as THREE from 'three'
import { FIELD_WIDTH } from '../../engine/coords'
import type { Position } from '../../types/play'

// Football y points downfield, and three.js looks down -z. The middle of the line of
// scrimmage is 0.
export function toScene({ x, y }: Position, fieldWidth = FIELD_WIDTH, height = 0): THREE.Vector3 {
  return new THREE.Vector3(x - fieldWidth / 2, height, -y)
}
