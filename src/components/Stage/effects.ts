import * as THREE from 'three'
import type { Bodies } from './body'
import type { Setting } from './scene'
import { clamp, ramp } from '../../engine/blend'
import { read, type Tracks } from './tracks'

// Speed and hits: streaks behind anyone running fast, turf flying off hard steps, and a ring
// when something big happens. All of it is worked out from the time, so it also looks right
// in slow motion, or when someone drags the timeline backward.

type V = THREE.Vector3
type Burst = { time: number; at: V; push: V; many: number; color: THREE.Color }
type Pulse = { time: number; size: number; isFlat: boolean; mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> }

// Points in one streak, and how high up each runner's streaks are.
const LONG = 12
const HEIGHTS = [1.3, 0.75]
// Seconds a streak reaches back.
const REACH = 0.34
const MOST_SPECKS = 700
const SPECK_LIFE = 0.55
const PULSE_LIFE = 0.55
const GRAVITY = 9

// The same "random" number every time for the same speck.
const chance = (n: number) => {
  const wild = Math.sin(n * 127.1) * 43758.5453
  return wild - Math.floor(wild)
}

export function makeEffects({ offense, defense, isDay }: Setting) {
  const group = new THREE.Group()
  const blending = isDay ? THREE.NormalBlending : THREE.AdditiveBlending
  const teams = { offense: new THREE.Color(offense), defense: new THREE.Color(defense) }
  // Sparks at night, and bits of grass by day.
  const turf = new THREE.Color('#d9e8b0')
  const streakPaint = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending,
    vertexShader: 'attribute vec4 tint; varying vec4 c; void main() { c = tint; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec4 c; void main() { gl_FragColor = c;\n#include <colorspace_fragment>\n}',
  })
  const speckPaint = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending,
    uniforms: { tall: { value: 800 } },
    vertexShader: `attribute vec4 tint; attribute float size; uniform float tall; varying vec4 c;
      void main() {
        c = tint;
        vec4 at = modelViewMatrix * vec4(position, 1.);
        gl_Position = projectionMatrix * at;
        gl_PointSize = clamp(size * tall * projectionMatrix[1][1] * .5 / -at.z, 1.5, 24.);
      }`,
    fragmentShader: `varying vec4 c;
      void main() {
        float edge = smoothstep(.5, .2, length(gl_PointCoord - .5));
        gl_FragColor = vec4(c.rgb, c.a * edge);
        #include <colorspace_fragment>
      }`,
  })
  const specks = new THREE.Points(new THREE.BufferGeometry(), speckPaint)
  const speckParts = {
    position: new THREE.BufferAttribute(new Float32Array(MOST_SPECKS * 3), 3),
    tint: new THREE.BufferAttribute(new Float32Array(MOST_SPECKS * 4), 4),
    size: new THREE.BufferAttribute(new Float32Array(MOST_SPECKS), 1),
  }
  for (const part of Object.values(speckParts)) part.setUsage(THREE.DynamicDrawUsage)
  for (const [name, part] of Object.entries(speckParts)) specks.geometry.setAttribute(name, part)
  specks.frustumCulled = false
  specks.renderOrder = 7
  group.add(specks)

  let streaks: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> | undefined
  let bursts: Burst[] = []
  let pulses: Pulse[] = []
  // Whether the graphics card still has streaks from the last frame.
  let wasStreaking = true
  let shown: { tracks: Tracks; bodies: Bodies } | undefined

  function clear() {
    streaks?.geometry.dispose()
    if (streaks) group.remove(streaks)
    for (const { mesh } of pulses) {
      group.remove(mesh)
      mesh.geometry.dispose()
      mesh.material.dispose()
    }
    streaks = undefined
    pulses = []
    bursts = []
  }

  function setPlay(tracks: Tracks, bodies: Bodies) {
    clear()
    shown = { tracks, bodies }
    const { list, pass, runner, tackle, end, begin } = tracks
    const ribbons = list.length * HEIGHTS.length
    if (ribbons > 0) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(ribbons * LONG * 6), 3))
      geometry.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(ribbons * LONG * 8), 4))
      geometry.setIndex(
        Array.from({ length: ribbons }, (_, r) =>
          Array.from({ length: LONG - 1 }, (_, i) => [0, 1, 2, 1, 3, 2].map((corner) => (r * LONG + i) * 2 + corner)),
        ).flat(2),
      )
      streaks = new THREE.Mesh(geometry, streakPaint)
      streaks.frustumCulled = false
      streaks.renderOrder = 7
      group.add(streaks)
    }

    list.forEach((me, i) => {
      const color = isDay ? turf : teams[me.player.side]
      for (const { time, at, push, isHard } of bodies.stepsOf(i)) {
        // Every step at a full run kicks up a little, and a hard cut kicks up a lot.
        const speed = read(me.pace, begin, time)
        if (isHard) bursts.push({ time, at, push, many: 14, color })
        else if (speed > 5) bursts.push({ time, at, push, many: 3, color })
      }
    })

    const ring = (time: number, at: V, size: number, isFlat: boolean, color: THREE.ColorRepresentation) => {
      const material = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending,
        uniforms: { color: { value: new THREE.Color(color) }, age: { value: 0 } },
        vertexShader: 'varying vec2 at; void main() { at = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
        fragmentShader: `uniform vec3 color; uniform float age; varying vec2 at;
          void main() {
            float far = length(at);
            float edge = 1. - pow(1. - age, 3.);
            float line = smoothstep(edge - .32, edge, far) * smoothstep(edge + .015, edge - .015, far);
            gl_FragColor = vec4(color, line * (1. - age) * (1. - age));
            #include <colorspace_fragment>
          }`,
      })
      const geometry = new THREE.PlaneGeometry(2, 2)
      if (isFlat) geometry.rotateX(-Math.PI / 2)
      const mesh = new THREE.Mesh(geometry, material)
      mesh.position.copy(at)
      mesh.scale.setScalar(size)
      mesh.renderOrder = 9
      mesh.visible = false
      group.add(mesh)
      pulses.push({ time, size, isFlat, mesh })
    }
    if (end <= 0) return
    if (tracks.snapper !== undefined) ring(0, bodies.placeAt(tracks.snapper, 0, 0.03), 3.4, true, isDay ? '#ffffff' : offense)
    if (pass && !pass.isMissed) {
      ring(pass.caught, bodies.flightAt(pass.caught), 1.5, false, '#ffe08a')
      ring(pass.caught, bodies.placeAt(pass.receiver, pass.caught, 0.03), 3, true, '#ffe08a')
    } else if (runner && !pass) ring(runner.from, bodies.placeAt(runner.index, runner.from, 0.03), 2.4, true, '#ffe08a')
    if (tackle) {
      const at = bodies.placeAt(tackle.down, end, 1)
      ring(end, at, 1.7, false, '#ffffff')
      // They land a moment after the hit.
      const landed = bodies.placeAt(tackle.down, end + 0.4, 0.04)
      ring(end + 0.4, landed, 3, true, isDay ? '#ffffff' : defense)
      bursts.push({ time: end, at, push: new THREE.Vector3(), many: 18, color: isDay ? turf : teams.defense })
      bursts.push({ time: end + 0.4, at: landed, push: new THREE.Vector3(), many: 26, color: turf })
    }
  }

  // One of everything showing, so the graphics card can get ready before the play starts.
  // Getting ready in the middle of a play makes it stutter.
  function showAll() {
    specks.visible = true
    for (const { mesh } of pulses) mesh.visible = true
  }

  const side = new THREE.Vector3()
  const along = new THREE.Vector3()

  // `mine` is whose eyes we're looking through. His own streaks would be in the way.
  function draw(now: number, camera: THREE.Camera, tall: number, mine?: number) {
    if (!shown) return
    const { tracks: { list, begin, end }, bodies } = shown
    const eye = camera.position
    if (streaks) {
      const { position, tint } = streaks.geometry.attributes as Record<string, THREE.BufferAttribute>
      let isStreaking = false
      list.forEach((me, i) => {
        const color = teams[me.player.side]
        const speed = i === mine ? 0 : read(me.pace, begin, now)
        const strength = ramp(speed, 3, 7) * (1 - ramp(now, end, end + 0.35)) * (isDay ? 0.55 : 0.6)
        if (strength > 0) isStreaking = true
        const back = strength > 0 ? Array.from({ length: LONG }, (_, k) => bodies.placeAt(i, Math.max(begin, now - (1 - k / (LONG - 1)) * REACH))) : []
        const grow = clamp(eye.distanceTo(back.at(-1) ?? eye) / 16, 1, 2)
        HEIGHTS.forEach((height, h) => {
          for (let k = 0; k < LONG; k++) {
            const at = (i * HEIGHTS.length + h) * LONG + k
            const share = k / (LONG - 1)
            if (strength === 0) {
              for (const corner of [at * 2, at * 2 + 1]) {
                position.setXYZ(corner, 0, -9, 0)
                tint.setW(corner, 0)
              }
              continue
            }
            const { x, z } = back[k]
            along.copy(back[Math.min(LONG - 1, k + 1)]).sub(back[Math.max(0, k - 1)])
            side.set(x, height, z).sub(eye).cross(along)
            if (side.lengthSq() < 1e-9) side.set(0, 0, 0)
            else side.normalize().multiplyScalar((h ? 0.09 : 0.15) * grow * share)
            position.setXYZ(at * 2, x + side.x, height + side.y, z + side.z)
            position.setXYZ(at * 2 + 1, x - side.x, height - side.y, z - side.z)
            for (const corner of [at * 2, at * 2 + 1]) tint.setXYZW(corner, color.r, color.g, color.b, strength * share ** 1.5)
          }
        })
      })
      streaks.visible = isStreaking
      if (isStreaking || wasStreaking) position.needsUpdate = tint.needsUpdate = true
      wasStreaking = isStreaking
    }

    const { position, tint, size } = speckParts
    let count = 0
    bursts.forEach(({ time, at, push, many, color }, b) => {
      const age = now - time
      if (age < 0 || age > SPECK_LIFE) return
      for (let k = 0; k < many && count < MOST_SPECKS; k++) {
        const luck = (n: number) => chance(b * 31 + k * 7 + n)
        const way = luck(1) * Math.PI * 2
        const out = 0.4 + luck(2) * (many > 5 ? 1.9 : 0.7)
        const up = (many > 5 ? 1.6 : 1) + luck(3) * (many > 5 ? 2 : 0.8)
        position.setXYZ(
          count,
          at.x + (Math.cos(way) * out + push.x) * age,
          Math.max(0.03, at.y + up * age - (GRAVITY / 2) * age * age),
          at.z + (Math.sin(way) * out + push.z) * age,
        )
        tint.setXYZW(count, color.r, color.g, color.b, (1 - age / SPECK_LIFE) ** 1.3 * 0.95)
        size.setX(count, 0.045 + luck(4) * 0.06)
        count++
      }
    })
    specks.geometry.setDrawRange(0, count)
    specks.visible = count > 0
    speckPaint.uniforms.tall.value = tall
    if (count > 0) {
      for (const part of Object.values(speckParts)) {
        // Only the ones in use.
        part.clearUpdateRanges()
        part.addUpdateRange(0, count * part.itemSize)
        part.needsUpdate = true
      }
    }

    for (const { time, isFlat, mesh } of pulses) {
      const age = (now - time) / PULSE_LIFE
      mesh.visible = age > 0 && age < 1 && (isFlat || mine === undefined)
      mesh.material.uniforms.age.value = clamp(age)
      if (!isFlat) mesh.quaternion.copy(camera.quaternion)
    }
  }

  function dispose() {
    clear()
    specks.geometry.dispose()
    speckPaint.dispose()
    streakPaint.dispose()
  }

  return { group, setPlay, showAll, draw, dispose }
}
