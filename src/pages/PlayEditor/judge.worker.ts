import { findIdeas, judge, type Idea, type Score } from '../../engine/judge'
import type { Draft } from '../../types/draft'

export type Request = { job: 'judge' | 'ideas'; draft: Draft }
export type Reply = { job: 'judge'; scores: Score[] } | { job: 'ideas'; ideas: Idea[] }

// Runs beside the page, so drawing stays smooth while a play is scored.
self.onmessage = ({ data: { job, draft } }: MessageEvent<Request>) => {
  const reply: Reply = job === 'judge' ? { job, scores: judge(draft) } : { job, ideas: findIdeas(draft) }
  self.postMessage(reply)
}
