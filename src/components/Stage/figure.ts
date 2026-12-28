import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Side } from '../../types/play'

// A player built from simple solids, in yards. He stands at 0 and faces -z, which is
// downfield. Slightly bigger than life, so he's easy to see from the camera.
export const SCALE = 1.15

const HIP = 0.98
const THIGH = 0.47
const SHIN = 0.45
const SHOULDER = { x: 0.36, y: 0.52 }

type Kit = { jersey: string; letter: string; helmet: string; stripe: string; pants: string }

export type Figure = {
  root: THREE.Group
  // Everything above the hips.
  upper: THREE.Group
  legs: { thigh: THREE.Group; shin: THREE.Group }[]
  arms: { upper: THREE.Group; fore: THREE.Group }[]
  tag: THREE.Sprite
  ring: THREE.Mesh
}

type Part = { geometry: THREE.BufferGeometry; color: string; at?: [number, number, number]; size?: [number, number, number] }

// Joins solids into one mesh, each keeping its own color, so 22 players stay quick to draw.
function join(parts: Part[]): THREE.BufferGeometry {
  const painted = parts.map(({ geometry, color, at = [0, 0, 0], size = [1, 1, 1] }) => {
    const solid = geometry.clone().scale(...size).translate(...at)
    const { r, g, b } = new THREE.Color(color)
    const count = solid.getAttribute('position').count
    solid.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => [r, g, b]).flat()), 3))
    return solid
  })
  const joined = mergeGeometries(painted)
  for (const solid of [...painted, ...parts.map(({ geometry }) => geometry)]) solid.dispose()
  return joined
}

const SKIN = ['#8d5a3b', '#5b3724', '#c58f6b', '#744529', '#e0b08d', '#3f271b']

function kitOf(side: Side, styles: CSSStyleDeclaration): Kit {
  const team = side === 'offense' ? 'home' : 'away'
  const color = (name: string, otherwise: string) =>
    styles.getPropertyValue(`--color-${team}${name}`).trim() || otherwise
  return {
    jersey: color('', '#ffffff'),
    letter: color('-letter', '#000000'),
    helmet: color('-helmet', '#222222'),
    stripe: color('-stripe', '#ff7a1a'),
    pants: side === 'offense' ? '#20262d' : '#c3ccd5',
  }
}

const ball = (r: number) => new THREE.SphereGeometry(r, 14, 10)
const limb = (r: number, length: number) => new THREE.CapsuleGeometry(r, length, 3, 8)

function solidsFor(kit: Kit, skin: string) {
  const bar = (y: number) => new THREE.TorusGeometry(0.155, 0.014, 5, 12, Math.PI).rotateX(-Math.PI / 2).translate(0, y, -0.05)
  return {
    upper: join([
      { geometry: ball(0.2), color: kit.pants, size: [1.08, 0.75, 0.85], at: [0, 0, 0] },
      { geometry: new THREE.CylinderGeometry(0.27, 0.19, 0.5, 12), color: kit.jersey, size: [1, 1, 0.68], at: [0, 0.28, 0] },
      { geometry: ball(0.25), color: kit.jersey, size: [1.55, 0.62, 1], at: [0, 0.54, 0] },
      { geometry: limb(0.075, 0.1), color: skin, at: [0, 0.7, 0] },
      { geometry: ball(0.185), color: kit.helmet, size: [0.95, 1, 1.12], at: [0, 0.9, 0] },
      { geometry: ball(0.19), color: kit.stripe, size: [0.17, 1.02, 1.13], at: [0, 0.905, 0.004] },
      { geometry: ball(0.13), color: '#0b0d10', size: [0.95, 0.75, 0.6], at: [0, 0.865, -0.125] },
      { geometry: bar(0), color: '#cfd6dc', at: [0, 0.8, -0.07] },
      { geometry: bar(0), color: '#cfd6dc', at: [0, 0.86, -0.085] },
    ]),
    thigh: join([{ geometry: limb(0.105, THIGH - 0.14), color: kit.pants, at: [0, -THIGH / 2, 0] }]),
    shin: join([
      { geometry: limb(0.07, SHIN - 0.12), color: kit.jersey, at: [0, -SHIN / 2, 0] },
      { geometry: ball(0.1), color: '#101317', size: [0.75, 0.55, 1.5], at: [0, -SHIN + 0.01, -0.05] },
    ]),
    arm: join([
      { geometry: ball(0.125), color: kit.jersey, at: [0, -0.03, 0] },
      { geometry: limb(0.085, 0.12), color: kit.jersey, at: [0, -0.12, 0] },
      { geometry: limb(0.06, 0.14), color: skin, at: [0, -0.22, 0] },
    ]),
    fore: join([
      { geometry: limb(0.052, 0.17), color: skin, at: [0, -0.13, 0] },
      { geometry: ball(0.07), color: '#14181c', at: [0, -0.29, 0] },
    ]),
  }
}

export function textTexture(text: string, { color, back, edge }: { color: string; back?: string; edge?: string }) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  if (back) {
    pen.fillStyle = back
    pen.beginPath()
    pen.roundRect(6, 22, 116, 84, 12)
    pen.fill()
    if (edge) {
      pen.lineWidth = 7
      pen.strokeStyle = edge
      pen.stroke()
    }
  }
  pen.fillStyle = color
  pen.font = `800 ${back ? 74 : 104}px 'Saira Condensed', sans-serif`
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.fillText(text, 64, 68, 104)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

// Words as wide as they need to be. `ratio` is the width over the height.
export function signTexture(text: string, color: string): { texture: THREE.Texture; ratio: number } {
  const canvas = document.createElement('canvas')
  const pen = canvas.getContext('2d')!
  const font = "italic 800 72px 'Saira Condensed', sans-serif"
  pen.font = font
  canvas.width = Math.ceil(pen.measureText(text).width) + 40
  canvas.height = 96
  // Changing the size clears the font.
  pen.font = font
  pen.textAlign = 'center'
  pen.textBaseline = 'middle'
  pen.lineJoin = 'round'
  pen.lineWidth = 9
  pen.strokeStyle = 'rgba(4, 10, 8, .75)'
  pen.strokeText(text, canvas.width / 2, 51)
  pen.fillStyle = color
  pen.fillText(text, canvas.width / 2, 51)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return { texture, ratio: canvas.width / canvas.height }
}

// Makes players, sharing whatever they can.
export function figureMaker() {
  const styles = getComputedStyle(document.documentElement)
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 })
  const solids = new Map<string, ReturnType<typeof solidsFor>>()
  const letters = new THREE.PlaneGeometry(0.4, 0.4)
  const shadow = new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2)
  const dark = new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.38, depthWrite: false })
  const ring = new THREE.RingGeometry(0.78, 0.98, 32).rotateX(-Math.PI / 2)

  return function make(label: string, side: Side, index: number, isWatched: boolean): Figure {
    const tone = index % SKIN.length
    const key = `${side} ${tone}`
    const kit = kitOf(side, styles)
    if (!solids.has(key)) solids.set(key, solidsFor(kit, SKIN[tone]))
    const parts = solids.get(key)!
    const root = new THREE.Group()
    const body = new THREE.Group()
    body.scale.setScalar(SCALE)
    root.add(body)

    const upper = new THREE.Group()
    upper.position.y = HIP
    upper.add(new THREE.Mesh(parts.upper, material))
    const letter = new THREE.MeshBasicMaterial({ map: textTexture(label, { color: kit.letter }), transparent: true, depthWrite: false })
    const back = new THREE.Mesh(letters, letter)
    back.position.set(0, 0.36, 0.205)
    const front = new THREE.Mesh(letters, letter)
    front.position.set(0, 0.34, -0.205)
    front.rotation.y = Math.PI
    upper.add(back, front)

    const legs = [-1, 1].map((left) => {
      const thigh = new THREE.Group()
      thigh.position.set(left * 0.12, HIP - 0.02, 0)
      const shin = new THREE.Group()
      shin.position.y = -THIGH
      thigh.add(new THREE.Mesh(parts.thigh, material), shin)
      shin.add(new THREE.Mesh(parts.shin, material))
      return { thigh, shin }
    })
    const arms = [-1, 1].map((left) => {
      const arm = new THREE.Group()
      arm.position.set(left * SHOULDER.x, SHOULDER.y, 0)
      const fore = new THREE.Group()
      fore.position.y = -0.31
      arm.add(new THREE.Mesh(parts.arm, material), fore)
      fore.add(new THREE.Mesh(parts.fore, material))
      upper.add(arm)
      return { upper: arm, fore }
    })
    body.add(upper, ...legs.map(({ thigh }) => thigh))

    const spot = new THREE.Mesh(shadow, dark)
    spot.position.y = 0.01
    spot.renderOrder = 4
    const glow = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false }))
    glow.renderOrder = 5
    glow.visible = false

    const tag = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: textTexture(label, {
          color: isWatched ? '#1a0a00' : side === 'offense' ? '#10161d' : '#ffffff',
          back: isWatched ? '#ff8a33' : side === 'offense' ? '#f3f5f7' : '#17305c',
          edge: isWatched || side === 'offense' ? undefined : '#8fb2e8',
        }),
        depthTest: false,
        fog: false,
      }),
    )
    tag.renderOrder = 20
    root.add(spot, glow, tag)
    return { root, upper, legs, arms, tag, ring: glow }
  }
}

// How a player is holding himself. Amounts run from 0 to 1.
export type Pose = {
  // Seconds after the snap, which the steps are timed from.
  time: number
  // Yards per second, and whether he's going the way he faces.
  speed: number
  isBackward: boolean
  // Down in a lineman's stance.
  stance: number
  // Knees bent, ready to go.
  ready: number
  block: number
  // An arm going over the top of a blocker.
  swim: number
  // Arm back to throw, then through.
  windUp: number
  release: number
  reach: number
  carry: number
}

const STRIDE = 13.5

export function pose({ root, upper, legs, arms }: Figure, how: Pose) {
  const { time, speed, isBackward, stance, ready, block, swim, windUp, release, reach, carry } = how
  const pace = Math.min(1, speed / 7)
  const step = Math.sin(time * STRIDE) * (isBackward ? -1 : 1)
  const bend = Math.max(stance * 0.95, ready * 0.35, block * 0.35)
  legs.forEach(({ thigh, shin }, i) => {
    const swing = (i ? step : -step) * pace
    const lift = Math.max(0, Math.cos(time * STRIDE) * (i ? 1 : -1)) * pace
    thigh.rotation.x = swing * 0.85 + pace * 0.18 + bend * 0.95 + (i ? 0.12 : -0.12) * (ready + stance) * (1 - pace)
    shin.rotation.x = -(0.15 * pace + lift * 1.35 + bend * 1.75)
    thigh.rotation.z = (i ? 1 : -1) * (stance * 0.2 + block * 0.14 + ready * 0.08)
  })
  // Bent legs are shorter, so the hips drop to keep the feet down.
  const drop = THIGH + SHIN - (THIGH * Math.cos(bend * 0.95) + SHIN * Math.cos(bend * 0.8))
  const hips = HIP - drop + Math.abs(Math.cos(time * STRIDE)) * 0.045 * pace
  upper.position.y = hips
  for (const { thigh } of legs) thigh.position.y = hips - 0.02
  upper.rotation.x = -(pace * (isBackward ? -0.02 : 0.24) + stance * 0.95 + ready * 0.3 + block * 0.28 - windUp * 0.08 + release * 0.18)
  upper.rotation.y = step * pace * 0.1 + windUp * -0.5 + release * 0.35 + swim * 0.45
  arms.forEach(({ upper: arm, fore }, i) => {
    const side = i ? 1 : -1
    const swing = (i ? -step : step) * pace
    let lift = swing * 0.8 + stance * (i ? 0.75 : 0.5) + ready * 0.35
    let fold = 0.35 + pace * 1.15 + ready * 0.5
    let out = 0.12 + ready * 0.12
    const mix = (share: number, to: [number, number, number]) => {
      lift += (to[0] - lift) * share
      fold += (to[1] - fold) * share
      out += (to[2] - out) * share
    }
    mix(block, [1.35, 0.55, 0.05])
    if (i) mix(swim, [2.9, 0.5, 0.35])
    mix(i ? carry : carry * 0.2, [0.35, 1.9, 0.08])
    mix(reach, [1.75, 0.35, 0.02])
    // A right-handed throw.
    if (i) {
      mix(windUp, [1.5, 2.1, 1.05])
      mix(release, [1.9, 0.15, 0.1])
    } else mix(windUp, [1.2, 0.6, 0.1])
    arm.rotation.set(lift, 0, side * out)
    fore.rotation.x = fold
  })
  root.updateMatrixWorld()
}
