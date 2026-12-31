import * as THREE from 'three'
import type { Ball, Pass } from '../../engine/matchup'
import type { Play, Player, Position } from '../../types/play'
import { J, bodiesOf, type Bodies, type Frame } from './body'
import { cameraFor, isSky, skyFor, type Point, type Shot } from './camera'
import { crewMaker, makeFootball, makeTrail } from './crew'
import { makeEffects } from './effects'
import { buildField } from './field'
import { paintMarks, type Show } from './marks'
import { disposeOf, settingNow, toScene } from './scene'
import { clamp, ramp } from '../../engine/blend'
import { TAIL, heldBy, tracksOf, type Tracks } from './tracks'

export type Look = { shot: Shot; subject: string }

// How quickly the camera catches up. Higher is quicker.
const FOLLOW = 9
// A flight longer than this, in yards, is a cut instead.
const CUT = 34
const TAP_REACH = 52
// Seconds to ease into a new pose when the throw changes in the middle of a play.
const EASE = 0.16

// Pulls `now` toward `goal` like something with weight: it eases into moving and into stopping.
function settle(now: THREE.Vector3, goal: THREE.Vector3, speed: THREE.Vector3, pull: number, elapsed: number) {
  const off = now.clone().sub(goal)
  const push = speed.clone().addScaledVector(off, pull).multiplyScalar(elapsed)
  const fade = Math.exp(-pull * elapsed)
  speed.addScaledVector(push, -pull).multiplyScalar(fade)
  now.copy(goal).add(off.add(push).multiplyScalar(fade))
}

const still = window.matchMedia('(prefers-reduced-motion: reduce)')
const prefersStill = () => still.matches
// The longest to wait for the graphics card, in seconds, before drawing anyway.
const PATIENCE = 4

export function createStage(canvas: HTMLCanvasElement, fieldWidth: number, firstDown: number, hash: number) {
  // Throws if the phone can't do 3D. The caller shows a message.
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  // Asking the graphics card for error messages is slow, so only while developing.
  renderer.debug.checkShaderErrors = import.meta.env.DEV
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFShadowMap
  const setting = settingNow()
  const scene = new THREE.Scene()
  scene.fog = setting.isDay ? new THREE.Fog(setting.fog, 70, 260) : new THREE.Fog(setting.fog, 45, 170)
  const camera = new THREE.PerspectiveCamera(60, 1, 0.12, 400)
  const sun = new THREE.DirectionalLight(setting.isDay ? '#fff3d6' : '#dcebff', setting.isDay ? 2.7 : 2.4)
  sun.castShadow = true
  // Phones get a smaller shadow, which is quicker to draw.
  sun.shadow.mapSize.setScalar(window.matchMedia('(pointer: coarse)').matches ? 1024 : 2048)
  sun.shadow.bias = -0.0006
  sun.shadow.normalBias = 0.02
  const field = buildField(fieldWidth, firstDown, hash, setting)
  const marks = new THREE.Group()
  const crew = crewMaker(setting)
  const effects = makeEffects(setting)
  const football = makeFootball()
  const ballTrail = makeTrail(setting.isDay ? '#ffffff' : '#ffe9b0', 0.1, 0.85, setting.isDay)
  const runTrail = makeTrail(setting.offense, 0.1, 0.42, setting.isDay)
  scene.add(new THREE.HemisphereLight('#ffffff', '#335544', setting.isDay ? 1.9 : 2.1), sun, sun.target, field, marks, crew.group, effects.group, football, ballTrail.mesh, runTrail.mesh)

  let isStale = true
  // The card gets its shaders ready on its own. Drawing before then would freeze the page.
  let isReady = false
  let waited = 0
  let shown: { play: Play; ball?: Ball; pass?: Pass } | undefined
  let tracks: Tracks | undefined
  let bodies: Bodies | undefined
  let frame: Frame | undefined
  let look: Look = { shot: 'above', subject: '' }
  let watched = new Set<string>()
  let isFar = true
  let drawnAt = NaN
  // Seconds past the end of the play, for the tackle to finish.
  let after = 0
  // How fast the play is running, so the tackle falls at the same speed.
  let pace = 1
  // Where everyone was, next to their hips, when the play changed under them.
  let ease: { people: THREE.Vector3[][]; ball: THREE.Vector3; left: number } | undefined
  const orbit = { yaw: 0, pitch: 0, zoom: 1 }
  const from = new THREE.Vector3()
  const to = new THREE.Vector3()
  // How fast the camera is moving, and what it looks at.
  const fromSpeed = new THREE.Vector3()
  const toSpeed = new THREE.Vector3()

  function setPlay(play: Play, ball: Ball | undefined, pass: Pass | undefined, watch: Set<string>) {
    watched = watch
    isStale = true
    if (shown?.play === play && shown.ball === ball && shown.pass === pass) return
    const isSame =
      tracks !== undefined &&
      tracks.list.length === play.players.length &&
      tracks.list.every(({ player }, i) => player.id === play.players[i].id && player.label === play.players[i].label)
    shown = { play, ball, pass }
    tracks = tracksOf(play, ball, pass)
    bodies = bodiesOf(tracks, fieldWidth)
    effects.setPlay(tracks, bodies)
    if (isSame && frame) {
      ease = { people: frame.people.map((joints) => joints.map((joint) => joint.clone().sub(joints[J.pelvis]))), ball: frame.ball.clone(), left: EASE }
      warmUp()
      return
    }
    ease = undefined
    after = 0
    crew.setCast(tracks.list)
    isFar = true
    warmUp()
  }

  // Gets every shader ready now, not the first time it's seen.
  function warmUp() {
    effects.showAll()
    ballTrail.mesh.visible = runTrail.mesh.visible = true
    renderer.compile(scene, camera)
  }

  const setMarks = (show: Show) => {
    paintMarks(marks, show, watched, fieldWidth)
    isStale = true
  }

  function setLook(next: Look) {
    if (next.shot !== look.shot) Object.assign(orbit, { yaw: 0, pitch: 0, zoom: 1 })
    look = next
    isStale = true
  }

  // Swings a view from the sky around, or moves it closer.
  function turn(yaw: number, pitch: number, zoom: number) {
    orbit.yaw += yaw
    orbit.pitch = clamp(orbit.pitch + pitch, -1.5, 1.5)
    orbit.zoom = clamp(orbit.zoom * zoom, 0.35, 1.8)
    isStale = true
  }

  function poseAt(now: number, elapsed: number): Frame {
    const next = bodies!.frameAt(now)
    if (!ease || ease.left <= 0) return next
    const share = ramp(ease.left, 0, EASE)
    next.people.forEach((joints, i) => {
      const hips = joints[J.pelvis].clone()
      joints.forEach((joint, j) => joint.lerp(ease!.people[i][j].clone().add(hips), share))
    })
    next.ball.lerp(ease.ball, share)
    ease.left -= elapsed
    isStale = true
    return next
  }

  function aimCamera(at: Position, subject: Player | undefined, time: number, elapsed: number) {
    const place = ({ x, y, z }: Point) => toScene({ x, y }, fieldWidth, z)
    let goalFrom: THREE.Vector3
    let goalTo: THREE.Vector3
    const ball = { x: frame!.ball.x + fieldWidth / 2, y: -frame!.ball.z }
    if (isSky(look.shot)) {
      const { pass, runner } = tracks!
      const sent = pass ? ramp(time, pass.thrown - 0.1, pass.caught + 0.35) : runner ? ramp(time, runner.from, runner.from + 0.8) : 0
      const goal = skyFor(look.shot, ball, sent, fieldWidth, camera.aspect)
      goalTo = place(goal.to)
      const arm = new THREE.Spherical().setFromVector3(place(goal.from).sub(goalTo))
      arm.theta += orbit.yaw
      arm.phi = clamp(arm.phi + orbit.pitch, 0.0015, 1.5)
      arm.radius *= orbit.zoom
      goalFrom = new THREE.Vector3().setFromSpherical(arm).add(goalTo)
      if (Math.abs(camera.fov - goal.fov) > 0.01) {
        camera.fov = goal.fov
        camera.updateProjectionMatrix()
      }
    } else {
      const goal = cameraFor(look.shot, subject ?? 'ball', at, ball, time, fieldWidth)
      goalFrom = place(goal.from)
      goalTo = place(goal.to)
    }
    // The camera glides after whoever it's following.
    const isCut = isFar || from.distanceTo(goalFrom) > CUT || prefersStill()
    if (isCut) {
      from.copy(goalFrom)
      to.copy(goalTo)
      fromSpeed.set(0, 0, 0)
      toSpeed.set(0, 0, 0)
    } else {
      const pull = FOLLOW * (look.shot === 'eyes' || look.shot === 'close' ? 2.2 : 1)
      settle(from, goalFrom, fromSpeed, pull, elapsed)
      settle(to, goalTo, toSpeed, pull, elapsed)
    }
    isFar = false
    // Keep drawing until the camera settles, even if the play is paused.
    if (from.distanceTo(goalFrom) > 0.01 || to.distanceTo(goalTo) > 0.01 || fromSpeed.lengthSq() + toSpeed.lengthSq() > 0.001) isStale = true
    camera.position.copy(from)
    camera.lookAt(to)
    camera.updateMatrixWorld()
  }

  // The part of the field with sharp shadows.
  function aimSun(x: number, z: number) {
    const near = look.shot === 'eyes' || look.shot === 'close' ? 13 : 32
    const box = sun.shadow.camera
    if (box.right !== near) {
      Object.assign(box, { left: -near, right: near, top: near * 0.9, bottom: -near * 0.9, near: 5, far: 95 })
      box.updateProjectionMatrix()
    }
    sun.target.position.set(near > 20 ? x * 0.2 : x, 0, near > 20 ? z * 0.6 - 2 : z)
    sun.position.copy(sun.target.position).add(new THREE.Vector3(-14, 34, 14))
  }

  // Draws one frame if anything changed, and says if there's a picture yet. `elapsed` is real time, for the camera.
  function render(time: number, elapsed: number): boolean {
    if (!tracks || !bodies) return false
    if (!isReady) {
      waited += elapsed
      isReady = waited > PATIENCE || (renderer.info.programs ?? []).every((program) => (program as unknown as { isReady: () => boolean }).isReady())
      if (!isReady) return false
    }
    const moved = time - drawnAt
    const isOver = tracks.end > 0 && time >= tracks.end - 0.001
    const isFinishing = isOver && after < TAIL && !prefersStill()
    if (moved === 0 && !isStale && !isFinishing) return true
    isStale = false
    if (moved > 0 && moved < 0.3 && elapsed > 0) pace += (clamp(moved / elapsed, 0.2, 2) - pace) * 0.2
    if (!isOver) after = 0
    else if (isFinishing) after = Math.min(TAIL, after + elapsed * pace)
    if (Number.isNaN(moved) || Math.abs(moved) > 0.4) ease = undefined
    drawnAt = time
    const now = isOver ? tracks.end + after : time
    frame = poseAt(now, elapsed)

    const { list, pass, runner } = tracks
    const { people, ball, aim, spin } = frame
    const index = list.findIndex(({ player }) => player.id === look.subject)
    const subject = index < 0 ? undefined : list[index].player
    const spot = index < 0 ? ball : bodies.placeAt(index, now)
    aimCamera({ x: spot.x + fieldWidth / 2, y: -spot.z }, subject, now, elapsed)
    aimSun(spot.x, spot.z)

    const isInHisEyes = look.shot === 'eyes' && index >= 0
    const isUp = isSky(look.shot)
    crew.draw(
      list, people,
      (i) => {
        const { id, group } = list[i].player
        const isSubject = i === index
        return {
          ring: isSubject ? '#ffd23f' : watched.has(id) ? '#ffa14d' : undefined,
          isHidden: isSubject && isInHisEyes,
          // From the sky, letters on the line would sit on top of each other.
          hasTag: !(isSubject && (look.shot === 'above' || look.shot === 'close')) && !(isUp && !isSubject && (group === 'OL' || group === 'DL')),
        }
      },
      camera, isInHisEyes,
    )

    effects.group.visible = !prefersStill()
    if (effects.group.visible) effects.draw(now, camera, canvas.height, isInHisEyes ? index : undefined)
    // Once it's running, the names of the zones step back so you can see the players.
    const fade = 1 - 0.72 * ramp(now, 0, 0.6)
    for (const mark of marks.children) if (mark instanceof THREE.Sprite) mark.material.opacity = fade

    const reach = clamp(ball.distanceTo(camera.position) / 15, 1, 2.4)
    football.position.copy(ball)
    football.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), aim).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin))
    football.scale.setScalar(1.15 * reach)
    football.visible = !(isInHisEyes && (runner && now >= runner.from ? runner.index === index : !pass || now < pass.thrown) && (runner && now >= runner.from ? true : heldBy(tracks, now) === index))
    ballTrail.mesh.visible = pass !== undefined && now > pass.thrown && now < pass.caught + 0.3
    if (pass && ballTrail.mesh.visible) {
      const head = Math.min(now, pass.caught)
      const long = Math.min(0.42, head - pass.thrown) * (1 - ramp(now, pass.caught, pass.caught + 0.3))
      ballTrail.set((share) => bodies!.flightAt(head - (1 - share) * long), camera.position)
    }
    const fresh = runner ? ramp(now, runner.from, runner.from + 0.3) * (1 - ramp(now, tracks.end, tracks.end + 0.35)) : 0
    runTrail.mesh.visible = fresh > 0 && !(isInHisEyes && runner?.index === index)
    if (runner && runTrail.mesh.visible) runTrail.set((share) => bodies!.placeAt(runner.index, Math.min(now, tracks!.end) - (1 - share) * 0.55 * fresh, 0.95), camera.position)
    renderer.render(scene, camera)
    return true
  }

  function resize(width: number, height: number) {
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    // The buttons cover the bottom, so the middle of the picture sits a little higher.
    const share = isSky(look.shot) ? 0.11 : look.shot === 'above' || look.shot === 'close' ? 0.06 : 0
    camera.setViewOffset(width, height, 0, Math.min(90, height * share), width, height)
    if (!isSky(look.shot)) {
      // Wide enough for both sides of the formation, without stretching the edges on an upright phone.
      const across = look.shot === 'sideline' ? 46 : 68
      const up = (2 * Math.atan(Math.tan((across * Math.PI) / 360) / camera.aspect) * 180) / Math.PI
      camera.fov = Math.min(74, Math.max(36, up))
    }
    camera.updateProjectionMatrix()
    isStale = true
  }

  // The player nearest a tap, in pixels from the corner of the canvas. `among` leaves out the rest.
  function pick(x: number, y: number, among?: Set<string>): Player | undefined {
    const { clientWidth, clientHeight } = canvas
    let best: { player: Player; away: number } | undefined
    tracks?.list.forEach(({ player }, i) => {
      if (!frame || (among && !among.has(player.id)) || (look.shot === 'eyes' && player.id === look.subject)) return
      const chest = frame.people[i][J.mid].clone().project(camera)
      if (chest.z > 1) return
      const away = Math.hypot(((chest.x + 1) / 2) * clientWidth - x, ((1 - chest.y) / 2) * clientHeight - y)
      if (away < TAP_REACH && (!best || away < best.away)) best = { player, away }
    })
    return best?.player
  }

  function dispose() {
    crew.dispose()
    effects.dispose()
    for (const part of [field, marks, football, ballTrail.mesh, runTrail.mesh]) disposeOf(part)
    sun.shadow.map?.dispose()
    renderer.dispose()
  }

  return { setPlay, setMarks, setLook, turn, render, resize, pick, dispose }
}

export type StageScene = ReturnType<typeof createStage>
