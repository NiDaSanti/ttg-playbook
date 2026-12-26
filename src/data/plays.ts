import { playSchema, type Play } from '../types/play'
import slant from './slant.json'

// parse() throws on a bad play file, so mistakes show up in tests, not on a coach's phone.
export const plays: Play[] = [slant].map((play) => playSchema.parse(play))
