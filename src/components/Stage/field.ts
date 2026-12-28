import * as THREE from 'three'
import turfUrl from '../../assets/turf.webp'
import { toScene } from './scene'

// The field and the stadium around it. Paint is drawn in order on top of the grass
// without depth, so nothing flickers where it overlaps.
const BACK = 45
const FRONT = 75

const flat = (width: number, depth: number) => new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2)

function paint(color: string, opacity: number, order: number) {
  const material = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  return { material, order }
}

// The same shape in many places, drawn at once.
function stamp(geometry: THREE.BufferGeometry, spots: THREE.Vector3[], look: ReturnType<typeof paint>) {
  const mesh = new THREE.InstancedMesh(geometry, look.material, spots.length)
  spots.forEach((spot, i) => mesh.setMatrixAt(i, new THREE.Matrix4().setPosition(spot)))
  mesh.renderOrder = look.order
  mesh.frustumCulled = false
  return mesh
}

function numberTexture(text: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 128
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#fff'
  pen.font = "800 128px 'Saira Condensed', sans-serif"
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.letterSpacing = '26px'
  pen.fillText(text, 141, 70)
  const texture = new THREE.CanvasTexture(canvas)
  texture.anisotropy = 8
  return texture
}

// Rows of fans, far enough away to be dots of color.
function crowdTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 256
  const pen = canvas.getContext('2d')!
  pen.fillStyle = '#0a0e13'
  pen.fillRect(0, 0, 1024, 256)
  let seed = 11
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (let row = 0; row < 42; row++) {
    for (let seat = 0; seat < 256; seat++) {
      if (random() < 0.16 || seat % 32 < 2) continue
      const light = (22 + random() * 34) * (0.55 + (row / 42) * 0.6)
      pen.fillStyle = `hsl(${random() * 360} ${random() < 0.35 ? 42 : 9}% ${light}%)`
      pen.fillRect(seat * 4 + random(), row * 6 + random() * 1.5, 3, 4)
    }
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.wrapS = THREE.RepeatWrapping
  texture.repeat.x = 6
  return texture
}

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  const light = pen.createRadialGradient(64, 64, 2, 64, 64, 64)
  light.addColorStop(0, 'rgba(255,255,255,1)')
  light.addColorStop(0.16, 'rgba(235,244,255,.8)')
  light.addColorStop(0.4, 'rgba(190,215,255,.2)')
  light.addColorStop(1, 'rgba(180,210,255,0)')
  pen.fillStyle = light
  pen.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
}

export function buildField(fieldWidth: number, firstDown: number, hash: number, onLoad: () => void): THREE.Group {
  const all = new THREE.Group()
  const at = (x: number, y: number) => toScene({ x, y }, fieldWidth)
  const isFull = fieldWidth > 53

  const turf = new THREE.TextureLoader().load(turfUrl, onLoad)
  turf.wrapS = turf.wrapT = THREE.RepeatWrapping
  turf.repeat.set(24, 24)
  turf.colorSpace = THREE.SRGBColorSpace
  turf.anisotropy = 8
  const grass = new THREE.Mesh(flat(260, 260), new THREE.MeshStandardMaterial({ map: turf, color: '#d9e6cf', roughness: 1, depthWrite: false }))
  grass.renderOrder = -10
  grass.position.z = -15
  all.add(grass)

  const every = (step: number, from = -BACK, to = FRONT) =>
    Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step)
  const middle = fieldWidth / 2
  all.add(stamp(flat(fieldWidth, 5), every(10).map((y) => at(middle, y + 2.5)), paint('#000a02', 0.2, 1)))
  all.add(stamp(flat(fieldWidth, 0.13), every(5).map((y) => at(middle, y)), paint('#eef3ee', 0.8, 2)))
  const columns = [0.9, ...(isFull ? [hash, fieldWidth - hash] : []), fieldWidth - 0.9]
  const ticks = every(1).filter((y) => y % 5 !== 0).flatMap((y) => columns.map((x) => at(x, y)))
  all.add(stamp(flat(0.67, 0.12), ticks, paint('#eef3ee', 0.75, 2)))
  all.add(stamp(flat(1.8, BACK + FRONT), [-0.9, fieldWidth + 0.9].map((x) => at(x, (FRONT - BACK) / 2)), paint('#eef2ee', 0.85, 2)))

  if (isFull) {
    for (const yard of every(10)) {
      const number = 50 - Math.abs(50 - (40 + yard))
      if (number < 10) continue
      const material = new THREE.MeshBasicMaterial({ map: numberTexture(String(number)), transparent: true, opacity: 0.72, depthWrite: false })
      for (const [x, turn] of [[8, -Math.PI / 2], [fieldWidth - 8, Math.PI / 2]]) {
        const mesh = new THREE.Mesh(flat(5.4, 2.7), material)
        mesh.position.copy(at(x, yard))
        mesh.rotation.y = turn
        mesh.renderOrder = 2
        all.add(mesh)
      }
    }
  }
  all.add(stamp(flat(fieldWidth, 0.24), [at(middle, 0)], paint('#3aa0ff', 0.95, 3)))
  all.add(stamp(flat(fieldWidth, 0.24), [at(middle, firstDown)], paint('#ffd23f', 0.95, 3)))

  // A bowl of seats in two decks, with a ribbon of lights between them.
  const crowd = crowdTexture()
  const deck = (near: number, far: number, low: number, high: number, look: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(far, near, high - low, 72, 1, true), look)
    mesh.position.set(0, (low + high) / 2, -15)
    mesh.scale.z = 1.45
    all.add(mesh)
  }
  const inside = { side: THREE.BackSide, fog: false }
  const seats = (color: string) => new THREE.MeshBasicMaterial({ map: crowd, color, ...inside })
  deck(56, 56, 0, 1.6, new THREE.MeshBasicMaterial({ color: '#0b1420', ...inside }))
  deck(56, 74, 1.6, 15, seats('#a9b4c0'))
  deck(72, 72, 15, 17, new THREE.MeshBasicMaterial({ color: '#0d1218', ...inside }))
  deck(71.8, 71.8, 15.6, 16.4, new THREE.MeshBasicMaterial({ color: '#f07a22', ...inside }))
  deck(72, 90, 17, 34, seats('#76818d'))
  deck(90, 90, 34, 35.5, new THREE.MeshBasicMaterial({ color: '#161d25', ...inside }))

  const glow = glowTexture()
  for (let i = 0; i < 10; i++) {
    const angle = ((i + 0.5) / 10) * Math.PI * 2
    const light = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    light.position.set(Math.sin(angle) * 86, 41, Math.cos(angle) * 86 * 1.45 - 15)
    light.scale.set(26, 17, 1)
    all.add(light)
  }
  return all
}
