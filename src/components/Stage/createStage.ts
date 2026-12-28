import * as THREE from 'three'
import { facingAt, turnToward } from '../../engine/facing'
import type { Ball, Pass } from '../../engine/matchup'
import { holdAt, techniquesOf, type Technique } from '../../engine/line'
import { motionPath, positionAt } from '../../engine/motion'
import type { Zone } from '../../engine/zones'
import type { Play, Player, Position } from '../../types/play'
import { cameraFor, type Point, type Shot } from './camera'
import { buildField } from './field'
import { SCALE, figureMaker, pose, signTexture, type Figure } from './figure'
import { toScene } from './scene'

export type Show = {
  // Drawn routes on the grass, for the side being taught.
  routes: Player[]
  zones: Zone[]
}

export type Look = { shot: Shot; subject: string }

const ZONE_COLORS = { flat: '#ff9ecb', short: '#5fe0cf', deep: '#c3aeff' }
const CONTACT = 1.7
const SNAP = 0.28
// How quickly the camera catches up. Higher is quicker.
const FOLLOW = 5
// A flight longer than this, in yards, is a cut instead.
const CUT = 34
const TAP_REACH = 52

const ramp = (time: number, from: number, to: number) => Math.min(1, Math.max(0, (time - from) / (to - from)))

type Actor = { player: Player; figure: Figure; angle: number; isBlocker: boolean; technique?: Technique }

export function createStage(canvas: HTMLCanvasElement, fieldWidth: number, firstDown: number, hash: number) {
  // Throws if the phone can't do 3D. The caller shows a message.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#05090e')
  scene.fog = new THREE.Fog('#0a1218', 45, 170)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.12, 400)
  const sky = new THREE.HemisphereLight('#e6f0ff', '#2c4a2c', 1.9)
  const flood = new THREE.DirectionalLight('#fff6e6', 2.3)
  flood.position.set(-30, 50, 25)
  const fill = new THREE.DirectionalLight('#cfe2ff', 1.1)
  fill.position.set(35, 40, -30)
  scene.add(sky, flood, fill)

  let isStale = true
  scene.add(buildField(fieldWidth, firstDown, hash, () => (isStale = true)))
  const cast = new THREE.Group()
  const marks = new THREE.Group()
  scene.add(marks, cast)
  const make = figureMaker()

  const football = new THREE.Group()
  const leather = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 10).scale(1, 1, 1.75), new THREE.MeshStandardMaterial({ color: '#7a3d1a', roughness: 0.6 }))
  football.add(leather)
  for (const z of [-0.095, 0.095]) {
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.084, 0.009, 5, 16), new THREE.MeshBasicMaterial({ color: '#eee' }))
    stripe.position.z = z
    football.add(stripe)
  }
  football.scale.setScalar(1.7)
  scene.add(football)

  let actors: Actor[] = []
  let ball: Ball | undefined
  let pass: Pass | undefined
  let look: Look = { shot: 'above', subject: '' }
  let watched = new Set<string>()
  let isFar = true
  let drawnAt = NaN
  const from = new THREE.Vector3()
  const to = new THREE.Vector3()

  // Frees what was made for the last play. Shared solids stay.
  function clear(group: THREE.Group) {
    group.traverse((object) => {
      if (object instanceof THREE.Sprite) {
        object.material.map?.dispose()
        object.material.dispose()
      } else if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshBasicMaterial && object.material.map) {
        object.material.map.dispose()
        object.material.dispose()
      }
    })
    group.clear()
  }

  function setPlay(play: Play, nextBall: Ball | undefined, nextPass: Pass | undefined, watch: Set<string>) {
    const isSame =
      actors.length === play.players.length && actors.every(({ player }, i) => player.id === play.players[i].id && player.label === play.players[i].label)
    ball = nextBall
    pass = nextPass
    watched = watch
    isStale = true
    const blocks = (player: Player) => player.side === 'offense' && (player.pathType === 'block' || player.group === 'OL')
    const techniques = techniquesOf(play, false)
    if (isSame) {
      actors.forEach((actor, i) => {
        actor.player = play.players[i]
        actor.isBlocker = blocks(actor.player)
        actor.technique = techniques.get(actor.player.id)
      })
      return
    }
    clear(cast)
    actors = play.players.map((player, i) => {
      const figure = make(player.label, player.side, i * 7 + player.label.charCodeAt(0), watch.has(player.id))
      cast.add(figure.root)
      return { player, figure, angle: player.side === 'offense' ? 0 : 180, isBlocker: blocks(player), technique: techniques.get(player.id) }
    })
    isFar = true
  }

  // Zones and routes, painted on the grass.
  function setMarks({ zones, routes }: Show) {
    marks.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        object.material.dispose()
      }
    })
    clear(marks)
    const lay = (geometry: THREE.BufferGeometry, color: string, opacity: number, order: number) => {
      const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }))
      mesh.renderOrder = order
      marks.add(mesh)
      return mesh
    }
    for (const { center, rx, ry, kind, name } of zones) {
      const spot = toScene(center, fieldWidth)
      for (const [geometry, opacity] of [
        [new THREE.CircleGeometry(1, 48), 0.2],
        [new THREE.RingGeometry(0.965, 1, 64), 0.9],
      ] as const) {
        lay(geometry.rotateX(-Math.PI / 2).scale(rx, 1, ry), ZONE_COLORS[kind], opacity, 3).position.copy(spot)
      }
      const { texture, ratio } = signTexture(name, ZONE_COLORS[kind])
      const sign = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthWrite: false, fog: false }))
      sign.position.copy(spot).setY(0.35)
      sign.scale.set(1.25 * ratio, 1.25, 1)
      sign.renderOrder = 6
      marks.add(sign)
    }
    const lines = routes.flatMap(({ start, motion, path, id, pathType, option }) => [
      ...(motion ? [{ path: motionPath(motion, start), color: '#ffd23f', hasTip: false }] : []),
      ...(option ? [{ path: option.path, color: '#6fd3ff', hasTip: true }] : []),
      { path, color: watched.has(id) ? '#ff8a33' : pathType === 'block' ? '#c9d6cd' : '#ffffff', hasTip: true },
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
    isStale = true
  }

  function setLook(next: Look) {
    look = next
    isStale = true
  }

  const passer = () => actors.find(({ player }) => player.group === 'QB' && player.side === 'offense')

  // Who has the ball, if it isn't in the air. The ball's path runs just beside its holder.
  function holderAt(time: number): Actor | undefined {
    if (pass) {
      if (time < pass.time) return passer()
      return time < pass.arrives || pass.isMissed ? undefined : actors.find(({ player }) => player.id === pass?.receiver.id || player.id === `vs-${pass?.receiver.id}`)
    }
    if (!ball) return passer()
    const at = positionAt(ball, time)
    const near = actors
      .filter(({ player }) => player.side === 'offense')
      .map((actor) => {
        const { x, y } = positionAt(actor.player, time)
        return { actor, away: Math.hypot(x + 0.75 - at.x, y + 0.55 - at.y) }
      })
      .sort((a, b) => a.away - b.away)[0]
    return near?.actor
  }

  function placeBall(time: number, holder: Actor | undefined): Position {
    if (pass && !holder) {
      const quarterback = passer()
      const start = quarterback ? positionAt(quarterback.player, pass.time) : pass.to
      const share = Math.min(1, (time - pass.time) / (pass.arrives - pass.time))
      const spot = { x: start.x + (pass.to.x - start.x) * share, y: start.y + (pass.to.y - start.y) * share }
      const length = Math.hypot(pass.to.x - start.x, pass.to.y - start.y)
      // Longer throws go higher.
      const dropped = Math.max(0, time - pass.arrives) * 5
      const height = Math.max(0.2, 2.25 + (1.55 - 2.25) * share + length * 0.28 * share * (1 - share) - dropped)
      const next = toScene(pass.to, fieldWidth, height + length * 0.28 * (0.5 - share))
      football.position.copy(toScene(spot, fieldWidth, height))
      football.lookAt(next)
      // Stops spinning once it's down.
      football.rotateZ(Math.min(time, pass.arrives) * 40)
      return spot
    }
    if (!holder) return { x: fieldWidth / 2, y: 0 }
    const { player, figure, angle } = holder
    const at = positionAt(player, time)
    const turn = (-angle * Math.PI) / 180
    const isPasser = player.group === 'QB'
    const isThrowing = isPasser && pass && time > pass.time - 0.4
    const hand = isThrowing ? [0.42, 1.95, 0.05] : isPasser ? [0.1, 1.42, -0.36] : [0.3, 1.25, -0.2]
    const spot = new THREE.Vector3(...hand).multiplyScalar(SCALE).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn).add(figure.root.position)
    // The snap: off the grass and back to the quarterback.
    const share = isPasser ? ramp(time, 0, SNAP) : 1
    football.position.copy(toScene({ x: fieldWidth / 2, y: -0.25 }, fieldWidth, 0.17)).lerp(spot, share)
    football.rotation.set(0, share < 1 ? 0 : turn + (isPasser ? 0.9 : 0.2), 0)
    return at
  }

  // Draws one frame if anything changed. `elapsed` is real time, for the camera.
  function render(time: number, elapsed: number) {
    const isMoving = time !== drawnAt
    if (!isMoving && !isStale) return
    const hasJumped = Math.abs(time - drawnAt) > 0.4 || Number.isNaN(drawnAt)
    drawnAt = time

    const everyone = actors.map(({ player }) => player)
    const holds = actors.map(({ player, technique }) => holdAt(player, everyone, time, technique))
    const places = everyone.map((player, i) => {
      const { x, y } = positionAt(player, time)
      return { x: x + holds[i].push.x, y: y + holds[i].push.y }
    })
    const holder = holderAt(time)
    for (const [i, actor] of actors.entries()) {
      const { player, figure } = actor
      const { angle, speed } = facingAt(player, time)
      const isOffense = player.side === 'offense'
      const near = places
        .map((place, j) => ({ place, away: actors[j].player.side === player.side ? Infinity : Math.hypot(place.x - places[i].x, place.y - places[i].y) }))
        .sort((a, b) => a.away - b.away)[0]
      const isLine = player.group === 'OL' || player.group === 'DL'
      const isBlocking = time > 0.15 && near && near.away < CONTACT && holder !== actor && (actor.isBlocker || isLine)
      // Two men locked up face each other.
      const wanted = isBlocking ? (Math.atan2(near.place.x - places[i].x, near.place.y - places[i].y) * 180) / Math.PI : angle
      actor.angle = turnToward(actor.angle, wanted, hasJumped ? 1 : Math.min(1, elapsed * 9))
      const heading = facingAt({ ...player, side: 'offense', group: 'WR' }, time).angle
      const isPasser = player.group === 'QB' && isOffense
      const isTarget = pass !== undefined && (player.id === pass.receiver.id || player.id === `vs-${pass.receiver.id}`)
      const started = ramp(time, 0.02, 0.3)
      const isStanding = speed < 0.6 && !isBlocking
      figure.root.position.copy(toScene(places[i], fieldWidth))
      figure.root.rotation.y = (-actor.angle * Math.PI) / 180
      pose(figure, {
        time,
        // Feet keep driving in a block.
        speed: Math.max(speed, holds[i].grip * 2.6),
        swim: holds[i].swim,
        isBackward: speed > 0 && Math.cos(((heading - actor.angle) * Math.PI) / 180) < -0.2,
        stance: isLine ? 1 - started : 0,
        ready: isLine || isPasser ? 0 : player.side === 'defense' && player.group !== 'DB' ? (isStanding ? 1 : 1 - started) : isStanding ? 0.5 : 0.5 * (1 - started),
        block: isBlocking || (actor.isBlocker && time > 0.15 && player.group === 'OL') ? ramp(time, 0.12, 0.35) : 0,
        windUp: isPasser && pass ? ramp(time, pass.time - 0.38, pass.time - 0.12) * (1 - ramp(time, pass.time - 0.04, pass.time + 0.04)) : 0,
        release: isPasser && pass ? ramp(time, pass.time - 0.06, pass.time + 0.05) * (1 - ramp(time, pass.time + 0.2, pass.time + 0.5)) : 0,
        reach: isTarget && pass ? ramp(time, pass.arrives - 0.32, pass.arrives - 0.08) * (1 - ramp(time, pass.arrives + 0.08, pass.arrives + 0.3)) : 0,
        carry: holder === actor && !isPasser ? 1 : isPasser && holder === actor ? 0.6 * ramp(time, 0.1, SNAP) : 0,
      })
      const isSubject = player.id === look.subject
      figure.root.visible = !(isSubject && look.shot === 'eyes')
      figure.ring.visible = isSubject || watched.has(player.id)
      const glow = figure.ring.material as THREE.MeshBasicMaterial
      glow.color.set(isSubject ? '#ffd23f' : '#ff8a33')
    }
    const ballAt = placeBall(time, holder)
    football.visible = !(look.shot === 'eyes' && holder?.player.id === look.subject)

    // The camera glides after whoever it's following.
    const subject = actors.find(({ player }) => player.id === look.subject)
    const at = subject ? positionAt(subject.player, time) : ballAt
    const goal = cameraFor(look.shot, subject?.player ?? 'ball', at, ballAt, time, fieldWidth)
    const place = ({ x, y, z }: Point) => toScene({ x, y }, fieldWidth, z)
    const [goalFrom, goalTo] = [place(goal.from), place(goal.to)]
    const isCut = isFar || from.distanceTo(goalFrom) > CUT || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const share = isCut ? 1 : 1 - Math.exp(-FOLLOW * elapsed * (look.shot === 'eyes' ? 2.2 : 1))
    from.lerp(goalFrom, share)
    to.lerp(goalTo, share)
    isFar = false
    // Keep drawing until the camera settles, even if the play is paused.
    isStale = from.distanceTo(goalFrom) > 0.01 || to.distanceTo(goalTo) > 0.01
    camera.position.copy(from)
    camera.lookAt(to)

    for (const { player, figure } of actors) {
      const away = figure.root.position.distanceTo(from)
      const isSubject = player.id === look.subject
      // Far away, letters stop shrinking, so deep players can still be told apart.
      const size = Math.min(1.9, Math.max(0.62, away * 0.034))
      figure.tag.scale.set(size, size, 1)
      figure.tag.position.set(0, 2.3 * SCALE + size * 0.28, 0)
      figure.tag.visible = !(isSubject && look.shot === 'above') && away > 1.5
      figure.tag.material.opacity = 0.94
    }
    renderer.render(scene, camera)
  }

  function resize(width: number, height: number) {
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    // Wide enough for both sides of the formation, without stretching the edges on an upright phone.
    const across = look.shot === 'sideline' ? 46 : 68
    const up = (2 * Math.atan(Math.tan((across * Math.PI) / 360) / camera.aspect) * 180) / Math.PI
    camera.fov = Math.min(74, Math.max(36, up))
    camera.updateProjectionMatrix()
    isStale = true
  }

  // The player nearest a tap, in pixels from the corner of the canvas. `among` leaves out the rest.
  function pick(x: number, y: number, among?: Set<string>): Player | undefined {
    const { clientWidth, clientHeight } = canvas
    let best: { player: Player; away: number } | undefined
    for (const { player, figure } of actors) {
      if (!figure.root.visible || (among && !among.has(player.id))) continue
      const chest = figure.root.position.clone().setY(1.5).project(camera)
      if (chest.z > 1) continue
      const away = Math.hypot(((chest.x + 1) / 2) * clientWidth - x, ((1 - chest.y) / 2) * clientHeight - y)
      if (away < TAP_REACH && (!best || away < best.away)) best = { player, away }
    }
    return best?.player
  }

  function dispose() {
    clear(cast)
    clear(marks)
    scene.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose()
        for (const material of [object.material].flat()) {
          if ('map' in material) (material.map as THREE.Texture | null)?.dispose()
          material.dispose()
        }
      }
    })
    renderer.dispose()
  }

  return { setPlay, setMarks, setLook, render, resize, pick, dispose }
}

export type StageScene = ReturnType<typeof createStage>
