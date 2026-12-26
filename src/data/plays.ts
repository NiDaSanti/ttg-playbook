import { playSchema, type Play } from '../types/play'
import insideZone from './inside-zone.json'
import pistolCurlFlat from './pistol-curl-flat.json'
import pistolSmash from './pistol-smash.json'
import playActionBoot from './play-action-boot.json'
import playActionPost from './play-action-post.json'
import power from './power.json'
import samEdge from './sam-edge.json'
import shotgunMesh from './shotgun-mesh.json'
import shotgunRbScreen from './shotgun-rb-screen.json'
import slant from './slant.json'
import tossSweep from './toss-sweep.json'

const files = [
  slant,
  insideZone,
  power,
  tossSweep,
  playActionBoot,
  playActionPost,
  pistolCurlFlat,
  pistolSmash,
  shotgunMesh,
  shotgunRbScreen,
  samEdge,
]

// parse() throws on a bad play file, so mistakes show up in tests, not on a coach's phone.
export const plays: Play[] = files.map((play) => playSchema.parse(play))
