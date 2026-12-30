import type { DraftPlayer } from '../types/draft'
import type { DrawnPoint, Group } from '../types/play'
import { FIELD_WIDTH } from './coords'
import { isSamePosition, snapToField } from './draft'

// Assignments a coach can give with one tap, instead of drawing them.
export type Assignment = { name: string; pathType: 'route' | 'block'; points: DrawnPoint[] }

// Steps are written for a player on the left: x is yards toward the middle of the field.
// Receivers' depths count from the line, and everyone else's from where he stands.
type Step = [x: number, y: number]
type Preset = { name: string; steps: Step[]; isBlock?: boolean; fromPlayer?: boolean }

const ROUTES: Preset[] = [
  { name: 'Hitch', steps: [[0, 6], [0.5, 5]] },
  { name: 'Slant', steps: [[0, 3], [7, 7]] },
  { name: 'Out', steps: [[0, 10], [-6, 10]] },
  { name: 'In', steps: [[0, 10], [10, 10]] },
  { name: 'Curl', steps: [[0, 12], [1.5, 10]] },
  { name: 'Comeback', steps: [[0, 14], [-3, 12]] },
  { name: 'Post', steps: [[0, 10], [6, 20]] },
  { name: 'Corner', steps: [[0, 10], [-5, 18]] },
  { name: 'Go', steps: [[0, 20]] },
  { name: 'Drag', steps: [[2, 2], [16, 5]] },
  { name: 'Flat', steps: [[0, 1], [-5, 3]] },
  { name: 'Quick out', steps: [[0, 5], [-5, 5]] },
]

// A back's side is wherever he runs, so these are left and right.
const BACK_ROUTES: Preset[] = [
  { name: 'Flat left', steps: [[-6, 2.5], [-12, 4]], fromPlayer: true },
  { name: 'Flat right', steps: [[6, 2.5], [12, 4]], fromPlayer: true },
  { name: 'Wheel left', steps: [[-9, 2], [-13, 6], [-13, 20]], fromPlayer: true },
  { name: 'Wheel right', steps: [[9, 2], [13, 6], [13, 20]], fromPlayer: true },
  { name: 'Angle left', steps: [[4, 6], [-2, 11]], fromPlayer: true },
  { name: 'Angle right', steps: [[-4, 6], [2, 11]], fromPlayer: true },
]

const RUNS: Preset[] = [
  { name: 'Dive left', steps: [[-1.5, 4], [-1.5, 14]], fromPlayer: true },
  { name: 'Dive right', steps: [[1.5, 4], [1.5, 14]], fromPlayer: true },
  { name: 'Off tackle left', steps: [[-5, 5], [-7, 15]], fromPlayer: true },
  { name: 'Off tackle right', steps: [[5, 5], [7, 15]], fromPlayer: true },
  { name: 'Counter left', steps: [[2, 1], [-4, 5], [-5, 15]], fromPlayer: true },
  { name: 'Counter right', steps: [[-2, 1], [4, 5], [5, 15]], fromPlayer: true },
  { name: 'Sweep left', steps: [[-10, 1], [-15, 7], [-15, 16]], fromPlayer: true },
  { name: 'Sweep right', steps: [[10, 1], [15, 7], [15, 16]], fromPlayer: true },
]

// Right behind the center, for a yard or two.
const SNEAK: Preset = { name: 'Sneak', steps: [[0, 4], [0, 9]], fromPlayer: true }

const DROPS: Preset[] = [
  { name: '3-step drop', steps: [[0, -2.5]], fromPlayer: true },
  { name: '5-step drop', steps: [[0, -5]], fromPlayer: true },
  { name: 'Roll left', steps: [[-3, -2], [-10, -1]], fromPlayer: true },
  { name: 'Roll right', steps: [[3, -2], [10, -1]], fromPlayer: true },
]

const BLOCKS: Preset[] = [
  { name: 'Pass block', steps: [], isBlock: true, fromPlayer: true },
  { name: 'Drive', steps: [[0, 2]], isBlock: true, fromPlayer: true },
  { name: 'Reach left', steps: [[-2, 1.5]], isBlock: true, fromPlayer: true },
  { name: 'Reach right', steps: [[2, 1.5]], isBlock: true, fromPlayer: true },
  { name: 'Pull left', steps: [[-1, -1.5], [-7, -1.5], [-8, 3]], isBlock: true, fromPlayer: true },
  { name: 'Pull right', steps: [[1, -1.5], [7, -1.5], [8, 3]], isBlock: true, fromPlayer: true },
]

export type Tree = { title: string; presets: Assignment[] }

// What this player can be told to do, most likely first.
export function treesFor(player: DraftPlayer, fieldWidth = FIELD_WIDTH): Tree[] {
  const { group, start } = player
  const inside = start.x <= fieldWidth / 2 ? 1 : -1
  const fill = ({ name, steps, isBlock, fromPlayer }: Preset): Assignment => ({
    name,
    pathType: isBlock ? 'block' : 'route',
    points: steps
      .map(([x, y]) =>
        snapToField(
          { x: start.x + x * (fromPlayer ? 1 : inside), y: fromPlayer ? start.y + y : y },
          undefined,
          fieldWidth,
        ),
      )
      // Near the sideline, two steps can end up on the same spot.
      .filter((point, i, all) => !isSamePosition(point, all[i - 1] ?? start)),
  })
  const tree = (title: string, presets: Preset[]): Tree => ({ title, presets: presets.map(fill) })
  const blocks = tree('Block', BLOCKS)
  const trees: Partial<Record<Group, Tree[]>> = {
    QB: [tree('Pass', DROPS), tree('Run', [SNEAK, ...RUNS])],
    RB: [tree('Run', RUNS), tree('Routes', BACK_ROUTES), blocks],
    WR: [tree('Routes', ROUTES), blocks],
    TE: [tree('Routes', ROUTES), blocks],
    OL: [blocks, tree('Routes', ROUTES)],
  }
  return trees[group] ?? []
}

// Whether this is what he's doing now.
export const isAssigned = ({ group, points, pathType }: DraftPlayer, preset: Assignment): boolean =>
  // A lineman nobody has drawn for pass blocks already.
  (pathType === preset.pathType || (group === 'OL' && preset.points.length === 0)) &&
  points.length === preset.points.length &&
  points.every((point, i) => isSamePosition(point, preset.points[i]))
