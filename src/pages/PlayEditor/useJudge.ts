import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { canJudge, type Idea, type Score } from '../../engine/judge'
import type { Draft } from '../../types/draft'
import type { Reply, Request } from './judge.worker'

// How long the drawing has to sit still before a score counts, in milliseconds. While
// something is being dragged, scores come and go.
const SETTLE = 700

const start = () => new Worker(new URL('./judge.worker.ts', import.meta.url), { type: 'module' })
const send = (worker: Worker, request: Request) => worker.postMessage(request)

type Scored = { of: Draft; scores: Score[] }

// The play's score, kept up to date in the background. `settled` is the score once the coach
// has stopped changing things, and `onSettled` is told about it once.
export function useJudge(draft: Draft, onSettled: (scores: Score[]) => void) {
  // Only what changes the score. A new name doesn't.
  const { category, teamSize, fieldWidth, format, players } = draft
  const latest = useMemo(
    () => ({ id: 'draft', name: 'Draft', description: '', category, teamSize, fieldWidth, format, players }) satisfies Draft,
    [category, teamSize, fieldWidth, format, players],
  )
  const [scored, setScored] = useState<Scored>()
  const [settled, setSettled] = useState<Scored>()
  const [found, setFound] = useState<{ of: Draft; ideas?: Idea[] }>()
  const judge = useRef<{ worker: Worker; busy?: Draft; next?: Draft }>(null)
  const seeker = useRef<Worker>(null)

  useEffect(() => {
    let worker: Worker
    try {
      worker = start()
    } catch {
      // An old browser. Everything works but the live score.
      return
    }
    const state: { worker: Worker; busy?: Draft; next?: Draft } = { worker }
    judge.current = state
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      const of = state.busy
      state.busy = undefined
      if (data.job === 'judge' && of) setScored({ of, scores: data.scores })
      // Whatever changed while it was working. Everything in between is skipped.
      if (state.next) {
        state.busy = state.next
        state.next = undefined
        send(worker, { job: 'judge', draft: state.busy })
      }
    }
    // It broke or didn't download. Without this, every score after it would wait on it for good.
    worker.onerror = () => {
      state.busy = undefined
      state.next = undefined
    }
    return () => {
      worker.terminate()
      judge.current = null
      seeker.current?.terminate()
      seeker.current = null
    }
  }, [])

  useEffect(() => {
    const state = judge.current
    if (!state || !canJudge(latest)) return
    if (state.busy) state.next = latest
    else {
      state.busy = latest
      send(state.worker, { job: 'judge', draft: latest })
    }
  }, [latest])

  const tell = useEffectEvent(onSettled)
  useEffect(() => {
    if (scored?.of !== latest) return
    const timer = setTimeout(() => {
      setSettled(scored)
      tell(scored.scores)
    }, SETTLE)
    return () => clearTimeout(timer)
  }, [scored, latest])

  // Its own worker, so the score keeps moving while it looks.
  const findIdeas = useCallback(() => {
    seeker.current?.terminate()
    let worker: Worker
    try {
      worker = start()
    } catch {
      setFound({ of: latest, ideas: [] })
      return
    }
    seeker.current = worker
    setFound({ of: latest })
    worker.onerror = () => {
      setFound({ of: latest, ideas: [] })
      worker.terminate()
    }
    worker.onmessage = ({ data }: MessageEvent<Reply>) => {
      if (data.job === 'ideas') setFound({ of: latest, ideas: data.ideas })
      worker.terminate()
    }
    send(worker, { job: 'ideas', draft: latest })
  }, [latest])

  const isOn = canJudge(latest)
  return {
    // The last score stays up while the next one is worked out.
    scores: isOn ? scored?.scores : undefined,
    settled: isOn && settled?.of === latest ? settled.scores : undefined,
    findIdeas,
    // Only for the play as it is now.
    ideas: found?.of === latest ? found.ideas : undefined,
    isLooking: found?.of === latest && found.ideas === undefined,
  }
}
export type Judged = ReturnType<typeof useJudge>
