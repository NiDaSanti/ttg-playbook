import { stopPlayersAt } from '../engine/motion'
import { playSchema, type Play } from '../types/play'
import twoMan from './2-man.json'
import cornerBlitz from './corner-blitz.json'
import cover2 from './cover-2.json'
import cover3 from './cover-3.json'
import cover4 from './cover-4.json'
import doubleAGap from './double-a-gap.json'
import edgeContain from './edge-contain.json'
import fireZone from './fire-zone.json'
import insideZone from './inside-zone.json'
import pinch from './pinch.json'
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

// parse() throws on a bad play file, so mistakes show up in tests, not on a coach's phone.
const offense: Play[] = [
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
].map((play) => playSchema.parse(play))

// A defense file only lists its defenders. The offense it faces is the play it
// beats, so fixing an offensive play fixes it here too.
const defense: Play[] = [
  samEdge,
  doubleAGap,
  fireZone,
  cornerBlitz,
  pinch,
  edgeContain,
  cover2,
  cover3,
  cover4,
  twoMan,
].map((file) => {
  const play = playSchema.parse(file)
  const opponent = offense.find((option) => option.id === play.beats)
  if (!opponent) throw new Error(`${play.name} needs an offensive play to beat`)
  const attackers = opponent.players.filter((player) => player.side === 'offense')
  return {
    ...play,
    players: [...stopPlayersAt(attackers, play.stopsAt), ...play.players],
  }
})

export const plays: Play[] = [...offense, ...defense]

// Every play beats one play on the other side and loses to a different one.
export function matchupsOf(play: Play): { beats?: Play; losesTo?: Play } {
  return {
    beats: plays.find((other) => other.id === play.beats),
    losesTo: plays.find((other) => other.beats === play.id),
  }
}
