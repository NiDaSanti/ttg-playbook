import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { J, JOINTS, bulkOf } from './body'
import { signTexture } from './labels'
import type { Setting } from './scene'
import { clamp, mix } from '../../engine/blend'
import type { Track } from './tracks'

// Draws the players: an O for a head on offense and an X on defense. Limbs, joints and heads
// are each drawn all at once, so a full field stays quick on a phone.

type V = THREE.Vector3

// From, to, and how thick at the start next to the rest of him. Each one thins out on the way.
const BONES: [number, number, number][] = [
  [J.neck, J.shoulderL, 1.6], [J.neck, J.shoulderR, 1.6], [J.shoulderL, J.elbowL, 1.3], [J.elbowL, J.handL, 0.9],
  [J.shoulderR, J.elbowR, 1.3], [J.elbowR, J.handR, 0.9], [J.pelvis, J.hipL, 1.35], [J.pelvis, J.hipR, 1.35],
  [J.hipL, J.kneeL, 1.4], [J.kneeL, J.ankleL, 0.98], [J.hipR, J.kneeR, 1.4], [J.kneeR, J.ankleR, 0.98],
  [J.ankleL, J.toeL, 1], [J.ankleR, J.toeR, 1],
]
// The back is one curve, drawn in this many pieces.
const SPINE = 14
const LIMBS = BONES.length
const KNOBS = JOINTS + SPINE
const THICK = 0.06
// How thick a limb is at its far end, next to where it starts.
const TAPER = 0.68
const UP = new THREE.Vector3(0, 1, 0)
const OUT = new THREE.Vector3(0, 0, 1)

const widthOf = (joint: number) => {
  if (joint === J.head) return 0
  if (joint <= J.neck) return 1.2
  if (joint <= J.shoulderR) return 1.3
  if (joint <= J.elbowR) return 0.9
  if (joint <= J.handR) return 1.05
  if (joint <= J.hipR) return 1.36
  if (joint <= J.kneeR) return 0.97
  return joint <= J.ankleR ? 0.98 : 0.7
}
// Narrow at the waist and wide at the chest. `share` goes from his hips to his head.
const trunkAt = (share: number) => (share < 0.6 ? mix(1.25, 1.6, share / 0.6) : mix(1.6, 0.85, (share - 0.6) / 0.4))

export type Seen = { ring?: string; isHidden?: boolean; hasTag: boolean }

export function crewMaker({ offense, defense, glow, isDay }: Setting) {
  const group = new THREE.Group()
  // How near someone has to be to turn to mesh, so you can see past him.
  const near = { value: new THREE.Vector2(1.6, 3.4) }
  const paint = new THREE.MeshStandardMaterial({ roughness: 0.5 })
  // A little light of their own and a bright edge, so they stand out from the grass.
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.glow = { value: glow }
    shader.uniforms.near = near
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float glow;\nuniform vec2 near;')
      .replace(
        '#include <clipping_planes_fragment>',
        `float solid = smoothstep(near.x, near.y, length(vViewPosition));
         if (solid < .999 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy / 1.5), vec2(.06711056, .00583715)))) > solid) discard;
         #include <clipping_planes_fragment>`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `float rim = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.2);
         totalEmissiveRadiance += diffuseColor.rgb * (glow + rim * 1.1);`,
      )
  }
  const bar = (turn: number) => new THREE.CapsuleGeometry(0.064, 0.52, 5, 12).rotateZ(turn)
  const shapes = {
    limb: new THREE.CylinderGeometry(TAPER, 1, 1, 12, 1, true),
    trunk: new THREE.CylinderGeometry(1, 1, 1, 12, 1, true),
    knob: new THREE.SphereGeometry(1, 10, 7),
    oh: new THREE.TorusGeometry(0.22, 0.06, 12, 36),
    ex: mergeGeometries([bar(Math.PI / 4), bar(-Math.PI / 4)]),
  }
  const halo = new THREE.RingGeometry(0.52, 0.64, 48).rotateX(-Math.PI / 2)
  let meshes: Record<keyof typeof shapes, THREE.InstancedMesh> | undefined
  let tags: THREE.Sprite[] = []
  let rings: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[] = []

  function clear() {
    for (const mesh of Object.values(meshes ?? {})) mesh.dispose()
    for (const { material } of tags) {
      material.map?.dispose()
      material.dispose()
    }
    for (const { material } of rings) material.dispose()
    group.clear()
    meshes = undefined
    tags = []
    rings = []
  }

  // Everyone on the field. Only needed again when that changes.
  function setCast(list: Track[]) {
    clear()
    if (list.length === 0) return
    const onOffense = list.filter(({ player }) => player.side === 'offense').length
    const add = (shape: keyof typeof shapes, count: number) => {
      const mesh = new THREE.InstancedMesh(shapes[shape], paint, Math.max(1, count))
      mesh.count = count
      mesh.castShadow = true
      mesh.frustumCulled = false
      group.add(mesh)
      return mesh
    }
    meshes = { limb: add('limb', list.length * LIMBS), trunk: add('trunk', list.length * SPINE), knob: add('knob', list.length * KNOBS), oh: add('oh', onOffense), ex: add('ex', list.length - onOffense) }
    const [warm, cool] = [new THREE.Color(offense), new THREE.Color(defense)]
    for (let i = 0; i < onOffense; i++) meshes.oh.setColorAt(i, warm)
    for (let i = 0; i < list.length - onOffense; i++) meshes.ex.setColorAt(i, cool)
    list.forEach(({ player }, i) => {
      const color = player.side === 'offense' ? warm : cool
      for (let k = 0; k < LIMBS; k++) meshes!.limb.setColorAt(i * LIMBS + k, color)
      for (let k = 0; k < SPINE; k++) meshes!.trunk.setColorAt(i * SPINE + k, color)
      for (let k = 0; k < KNOBS; k++) meshes!.knob.setColorAt(i * KNOBS + k, color)
      const { texture, ratio } = signTexture(player.label, player.side === 'offense' ? '#ffffff' : isDay ? '#d6e6ff' : '#bdeeff')
      const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, fog: false }))
      tag.renderOrder = 20
      tag.userData.ratio = ratio
      const ring = new THREE.Mesh(halo, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false }))
      ring.renderOrder = 5
      tags.push(tag)
      rings.push(ring)
      group.add(tag, ring)
    })
  }

  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const size = new THREE.Vector3()
  const middle = new THREE.Vector3()
  const along = new THREE.Vector3()
  const above = new THREE.Vector3()
  const crown = new THREE.Vector3()

  function draw(list: Track[], people: V[][], seen: (index: number) => Seen, camera: THREE.Camera, isInHisEyes: boolean) {
    if (!meshes) return
    const { limb, trunk, knob, oh, ex } = meshes
    // Through someone's eyes, the people right in front of you are the point.
    near.value.set(isInHisEyes ? 0.1 : 1.6, isInHisEyes ? 0.2 : 3.4)
    const bone = (mesh: THREE.InstancedMesh, at: number, a: V, b: V, thick: number) => {
      along.subVectors(b, a)
      const long = along.length() || 1e-5
      mesh.setMatrixAt(at, matrix.compose(middle.addVectors(a, b).multiplyScalar(0.5), turn.setFromUnitVectors(UP, along.divideScalar(long)), size.set(thick, long, thick)))
    }
    const ballAt = (at: number, place: V, thick: number) => knob.setMatrixAt(at, matrix.compose(place, turn.identity(), size.setScalar(thick)))
    const flip = camera.quaternion.clone().invert()
    above.setFromMatrixColumn(camera.matrixWorld, 1)
    let [ohs, exes] = [0, 0]
    people.forEach((joints, i) => {
      const { ring: color, isHidden, hasTag } = seen(i)
      const bulk = bulkOf(list[i])
      const away = joints[J.neck].distanceTo(camera.position)
      // Far away, lines get thicker and heads bigger, so nobody disappears.
      const thick = isHidden ? 0 : THICK * bulk * clamp(away / 17, 1, 2.1)
      const big = isHidden ? 0 : (0.96 + bulk * 0.1) * clamp(away / 19, 1, 2.3)
      BONES.forEach(([a, b, width], k) => bone(limb, i * LIMBS + k, joints[a], joints[b], thick * width))
      joints.forEach((joint, j) => ballAt(i * KNOBS + j, joint, thick * widthOf(j)))
      crown.copy(joints[J.neck]).lerp(joints[J.head], 0.42)
      const back = new THREE.CatmullRomCurve3([joints[J.pelvis], joints[J.mid], joints[J.neck], crown])
      let before = joints[J.pelvis]
      for (let k = 0; k < SPINE; k++) {
        const next = back.getPoint((k + 1) / SPINE)
        bone(trunk, i * SPINE + k, before, next, thick * trunkAt((k + 0.5) / SPINE))
        ballAt(i * KNOBS + JOINTS + k, next, thick * trunkAt((k + 1) / SPINE))
        before = next
      }
      // Heads face the camera, so an X is always an X, and tip with the body.
      const lean = joints[J.head].clone().sub(joints[J.neck]).applyQuaternion(flip)
      const upright = clamp(Math.hypot(lean.x, lean.y) / 0.25)
      const tip = -Math.atan2(lean.x, Math.max(lean.y, -0.2) + 0.12) * 0.75 * upright
      const place = joints[J.head].clone().addScaledVector(UP, (big - 1) * 0.16)
      matrix.compose(place, turn.setFromAxisAngle(OUT, tip).premultiply(camera.quaternion), size.setScalar(big))
      if (list[i].player.side === 'offense') oh.setMatrixAt(ohs++, matrix)
      else ex.setMatrixAt(exes++, matrix)

      // Letters stop shrinking far away, so deep players can still be told apart.
      const tag = tags[i]
      const tall = clamp(away * 0.03, 0.42, 1.7)
      tag.visible = hasTag && !isHidden && away > 1.5
      tag.scale.set(tall * tag.userData.ratio, tall, 1)
      tag.position.copy(place).addScaledVector(above, 0.3 * big + tall * 0.42)
      const ring = rings[i]
      ring.visible = color !== undefined
      if (color) ring.material.color.set(color)
      ring.position.copy(joints[J.pelvis]).setY(0.02)
      ring.scale.setScalar(clamp(away / 22, 1, 1.8))
    })
    for (const mesh of [limb, trunk, knob, oh, ex]) mesh.instanceMatrix.needsUpdate = true
  }

  function dispose() {
    clear()
    for (const shape of Object.values(shapes)) shape.dispose()
    halo.dispose()
    paint.dispose()
  }

  return { group, setCast, draw, dispose }
}

export function makeFootball(): THREE.Group {
  const all = new THREE.Group()
  const outline = Array.from({ length: 17 }, (_, i) => {
    const along = i / 8 - 1
    return new THREE.Vector2(0.105 * Math.max(0, 1 - along * along) ** 0.72 + 0.0001, along * 0.19)
  })
  const leather = new THREE.Mesh(
    new THREE.LatheGeometry(outline, 20),
    new THREE.MeshStandardMaterial({ color: '#a4501f', roughness: 0.55, emissive: '#a4501f', emissiveIntensity: 0.35 }),
  )
  leather.castShadow = true
  const white = new THREE.MeshBasicMaterial({ color: '#fff' })
  const laces = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.13, 0.02), white)
  laces.position.z = 0.102
  all.add(leather, laces)
  for (const y of [-0.118, 0.118]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.073, 0.009, 6, 20).rotateX(Math.PI / 2), white)
    band.position.y = y
    all.add(band)
  }
  return all
}

const TRAIL = 26

// A streak behind something moving. It thins out and always faces the camera.
export function makeTrail(color: string, width: number, strength: number, isDay: boolean) {
  const geometry = new THREE.BufferGeometry()
  const places = new THREE.BufferAttribute(new Float32Array(TRAIL * 6), 3)
  geometry.setAttribute('position', places)
  geometry.setAttribute('fade', new THREE.BufferAttribute(Float32Array.from({ length: TRAIL * 2 }, (_, i) => (Math.floor(i / 2) / (TRAIL - 1)) ** 1.6), 1))
  geometry.setIndex(Array.from({ length: TRAIL - 1 }, (_, i) => [0, 1, 2, 1, 3, 2].map((corner) => i * 2 + corner)).flat())
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide, forceSinglePass: true,
    blending: isDay ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: strength } },
    vertexShader: 'attribute float fade; varying float f; void main() { f = fade; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform vec3 color; uniform float strength; varying float f;
      void main() {
        gl_FragColor = vec4(color, f * strength);
        #include <colorspace_fragment>
      }`,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.frustumCulled = false
  mesh.renderOrder = 8
  const side = new THREE.Vector3()
  // `at` gives where it was, from 0 for the oldest to 1 for now.
  function set(at: (share: number) => V, eye: V) {
    const line = Array.from({ length: TRAIL }, (_, i) => at(i / (TRAIL - 1)))
    const grow = clamp(line[TRAIL - 1].distanceTo(eye) / 16, 1, 2.3)
    line.forEach((place, i) => {
      side.copy(place).sub(eye).cross(line[Math.min(TRAIL - 1, i + 1)].clone().sub(line[Math.max(0, i - 1)]))
      if (side.lengthSq() < 1e-9) side.set(0, 0, 0)
      else side.normalize().multiplyScalar(width * grow * (i / (TRAIL - 1)))
      places.setXYZ(i * 2, place.x + side.x, place.y + side.y, place.z + side.z)
      places.setXYZ(i * 2 + 1, place.x - side.x, place.y - side.y, place.z - side.z)
    })
    places.needsUpdate = true
  }
  return { mesh, set }
}
