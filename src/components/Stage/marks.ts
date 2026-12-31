import * as THREE from 'three'
import { motionPath } from '../../engine/motion'
import type { Zone } from '../../engine/zones'
import type { Player } from '../../types/play'
import { signTexture } from './labels'
import { disposeOf, toScene } from './scene'

export type Show = {
  // Drawn routes on the grass, for the side being taught.
  routes: Player[]
  zones: Zone[]
}

const ZONE_COLORS = { flat: '#ff9ecb', short: '#5fe0cf', deep: '#c3aeff' }

// Zones and routes, painted on the grass.
export function paintMarks(marks: THREE.Group, { zones, routes }: Show, watched: Set<string>, fieldWidth: number) {
  disposeOf(marks)
  marks.clear()
  const lay = (geometry: THREE.BufferGeometry, color: string, opacity: number, order: number) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }))
    mesh.renderOrder = order
    marks.add(mesh)
    return mesh
  }
  for (const { center, rx, ry, kind, name } of zones) {
    const spot = toScene(center, fieldWidth)
    lay(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2).scale(rx, 1, ry), ZONE_COLORS[kind], 0.2, 3).position.copy(spot)
    lay(new THREE.RingGeometry(0.965, 1, 64).rotateX(-Math.PI / 2).scale(rx, 1, ry), ZONE_COLORS[kind], 0.9, 3).position.copy(spot)
    const { texture, ratio } = signTexture(name, ZONE_COLORS[kind], { isItalic: true })
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, fog: false }))
    sign.position.copy(spot).setY(0.35)
    sign.scale.set(1.25 * ratio, 1.25, 1)
    sign.renderOrder = 6
    marks.add(sign)
  }
  const lines = routes.flatMap(({ start, motion, path, id, pathType, option }) => [
    ...(motion ? [{ path: motionPath(motion, start), color: '#ffd23f', hasTip: false }] : []),
    ...(option ? [{ path: option.path, color: '#6fd3ff', hasTip: true }] : []),
    { path, color: watched.has(id) ? '#ffa14d' : pathType === 'block' ? '#c9d6cd' : '#ffffff', hasTip: true },
  ])
  for (const { path, color, hasTip } of lines) {
    if (path.length < 2) continue
    const points = path.map((point) => toScene(point, fieldWidth))
    for (let i = 1; i < points.length; i++) {
      const length = points[i].distanceTo(points[i - 1])
      const strip = lay(new THREE.PlaneGeometry(0.2, length).rotateX(-Math.PI / 2), color, 0.75, 4)
      strip.position.copy(points[i]).lerp(points[i - 1], 0.5)
      strip.rotation.y = Math.atan2(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z)
    }
    if (!hasTip) continue
    const [before, end] = points.slice(-2)
    const tip = lay(new THREE.CircleGeometry(0.55, 3).rotateX(-Math.PI / 2), color, 0.85, 4)
    tip.position.copy(end)
    tip.rotation.y = Math.atan2(end.x - before.x, end.z - before.z) - Math.PI / 2
  }
}
