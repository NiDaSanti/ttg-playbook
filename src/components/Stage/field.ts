import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { paintedTexture } from './labels'
import { toScene, type Setting } from './scene'

// The field and the stadium around it. Every measure is a real one, because players judge
// their routes by it. Paint goes on in order without depth, so nothing flickers.

// The ball is on the offense's own 40, so its goal line is 40 yards back.
const OWN_GOAL = -40
const THEIR_GOAL = 60
const END_ZONE = 10
const CENTER = (OWN_GOAL + THEIR_GOAL) / 2

const flat = (width: number, depth: number) => new THREE.PlaneGeometry(width, depth).rotateX(-Math.PI / 2)

function skyDome([top, low]: Setting['sky']) {
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(260, 24, 16),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: { top: { value: new THREE.Color(top) }, low: { value: new THREE.Color(low) } },
      vertexShader: 'varying float h; void main() { h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 top; uniform vec3 low; varying float h;
        void main() {
          gl_FragColor = vec4(mix(low, top, smoothstep(0., .55, h)), 1.);
          #include <colorspace_fragment>
        }`,
    }),
  )
  dome.renderOrder = -20
  return dome
}

function glowTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const pen = canvas.getContext('2d')!
  const light = pen.createRadialGradient(64, 64, 2, 64, 64, 64)
  light.addColorStop(0, 'rgba(255,255,255,1)')
  light.addColorStop(0.15, 'rgba(230,245,255,.75)')
  light.addColorStop(0.45, 'rgba(170,215,255,.14)')
  light.addColorStop(1, 'rgba(160,210,255,0)')
  pen.fillStyle = light
  pen.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(canvas)
}

// Stadium lights, each with a soft beam.
function lamps() {
  const all = new THREE.Group()
  const glow = glowTexture()
  // Anything see-through with two sides is drawn twice, and set up again each time, unless it says
  // `forceSinglePass`. Light looks the same either way.
  const beam = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 at; varying vec3 n; varying vec3 eye;
      void main() {
        at = uv;
        n = normalize(normalMatrix * normal);
        vec4 place = modelViewMatrix * vec4(position, 1.);
        eye = normalize(-place.xyz);
        gl_Position = projectionMatrix * place;
      }`,
    fragmentShader: `varying vec2 at; varying vec3 n; varying vec3 eye;
      void main() { gl_FragColor = vec4(.7, .88, 1., pow(at.y, 2.2) * pow(abs(dot(n, eye)), 1.6) * .085); }`,
  })
  for (let i = 0; i < 6; i++) {
    const angle = ((i + 0.5) / 6) * Math.PI * 2
    const from = new THREE.Vector3(Math.sin(angle) * 88, 40, Math.cos(angle) * 132 - CENTER)
    const to = new THREE.Vector3(Math.sin(angle) * 14, 0, Math.cos(angle) * 20 - CENTER)
    const light = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }))
    light.position.copy(from)
    light.scale.set(30, 18, 1)
    const cone = new THREE.Mesh(new THREE.ConeGeometry(15, from.distanceTo(to), 28, 1, true), beam)
    cone.position.copy(from).lerp(to, 0.5)
    cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), from.clone().sub(to).normalize())
    all.add(light, cone)
  }
  return all
}

// Just the outline of the stands, with a ring in the team's color, so eyes stay on the play.
function stands({ seats, edge }: Setting) {
  const all = new THREE.Group()
  const paint = (color: THREE.ColorRepresentation, light = 1) =>
    new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(light), side: THREE.BackSide, fog: false })
  const [wall, lower, upper, ring] = [paint(seats, 0.72), paint(seats), paint(seats, 1.22), paint(edge)]
  const deck = (near: number, far: number, low: number, high: number, material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(far, near, high - low, 96, 1, true), material)
    mesh.position.set(0, (low + high) / 2, -CENTER)
    mesh.scale.z = 1.5
    all.add(mesh)
  }
  deck(58, 58, 0, 2, wall)
  deck(58, 76, 2, 14, lower)
  deck(76, 76, 14, 14.7, ring)
  deck(76, 76, 14.7, 17, wall)
  deck(76, 96, 17, 32, upper)
  deck(96, 96, 32, 32.35, ring)
  return all
}

export function buildField(fieldWidth: number, firstDown: number, hash: number, setting: Setting): THREE.Group {
  const all = new THREE.Group()
  const middle = fieldWidth / 2
  const isFull = fieldWidth > 53
  const paint = (color: string, opacity = 1) => new THREE.MeshLambertMaterial({ color, opacity, transparent: true, depthWrite: false })
  const lay = (geometry: THREE.BufferGeometry, material: THREE.Material, order: number, x = middle, y = 0) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.copy(toScene({ x, y }, fieldWidth))
    mesh.renderOrder = order
    mesh.receiveShadow = true
    all.add(mesh)
    return mesh
  }
  // Many flat pieces drawn as one.
  const pieces = (list: [width: number, depth: number, x: number, y: number][]) =>
    mergeGeometries(list.map(([width, depth, x, y]) => flat(width, depth).translate(x - middle, 0, -y)))
  const every = (step: number) => Array.from({ length: (THEIR_GOAL - OWN_GOAL) / step + 1 }, (_, i) => OWN_GOAL + i * step)

  lay(flat(320, 320), paint(setting.grass[0]), -9, middle, CENTER)
  lay(pieces(every(10).slice(0, -1).map((y) => [fieldWidth, 5, middle, y + 2.5])), paint(setting.grass[1]), -8)
  if (isFull) {
    for (const y of [OWN_GOAL - END_ZONE / 2, THEIR_GOAL + END_ZONE / 2]) {
      lay(flat(fieldWidth, END_ZONE), paint(setting.edge, 0.9), -7, middle, y)
      const words = paint(setting.line, 0.9)
      words.map = paintedTexture('TRAINED TO GO', 1024, 170, 150, 10)
      lay(flat(44, 7.3), words, 1, middle, y)
    }
  }

  const columns = [0.9, ...(isFull ? [hash, fieldWidth - hash] : []), fieldWidth - 0.9]
  const length = THEIR_GOAL - OWN_GOAL + END_ZONE * 2
  lay(
    pieces([
      ...every(5).map((y): [number, number, number, number] => [fieldWidth, y === OWN_GOAL || y === THEIR_GOAL ? 0.22 : 0.12, middle, y]),
      ...every(1).filter((y) => y % 5 !== 0).flatMap((y) => columns.map((x): [number, number, number, number] => [0.67, 0.11, x, y])),
      ...[-0.9, fieldWidth + 0.9].map((x): [number, number, number, number] => [1.8, length + 3.6, x, CENTER]),
      ...[OWN_GOAL - END_ZONE - 0.9, THEIR_GOAL + END_ZONE + 0.9].map((y): [number, number, number, number] => [fieldWidth, 1.8, middle, y]),
    ]),
    paint(setting.line, 0.82), 1,
  )
  if (isFull) {
    for (const y of every(10).slice(1, -1)) {
      const number = paint(setting.line, 0.8)
      number.map = paintedTexture(String(50 - Math.abs(y - CENTER)), 256, 128, 132, 34)
      lay(flat(5, 2.5), number, 1, 8, y).rotation.y = -Math.PI / 2
      lay(flat(5, 2.5), number, 1, fieldWidth - 8, y).rotation.y = Math.PI / 2
    }
  }
  lay(flat(fieldWidth, 0.22), paint('#3aa0ff', 0.95), 2)
  lay(flat(fieldWidth, 0.22), paint('#ffd23f', 0.95), 2, middle, firstDown)

  all.add(skyDome(setting.sky), stands(setting))
  if (!setting.isDay) all.add(lamps())
  return all
}
