import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { DRILLS_ON, isGroupOf, nextRep, type Rep } from '../../engine/drill'
import { toughest } from '../../engine/repStats'
import { useReps } from '../../store/reps'
import { sideSchema, type Side } from '../../types/play'
import { drillKindSchema, type DrillKind } from '../../types/rep'
import { NotFound } from '../NotFound'
import { Drill } from './Drill'
import { DrillSummary, type Answered } from './DrillSummary'
import { DRILLS, MIXES, REPS } from './drills'
import { usePracticePlays } from './usePlays'

export function DrillPage() {
  const { kind: name } = useParams()
  const kind = drillKindSchema.safeParse(name).data
  const mix = sideSchema.safeParse(name).data
  return kind || mix ? <DrillSet key={name} kind={kind} mix={mix} /> : <NotFound />
}

// One set of reps, then how it went. A mix has a bit of every drill for one side.
function DrillSet({ kind, mix }: { kind?: DrillKind; mix?: Side }) {
  const { plays, one, only, asked, ready, repsIn } = usePracticePlays()
  const navigate = useNavigate()
  const back = one ? `/train?play=${one.id}` : '/train'
  const who = mix ?? asked

  // What's still being missed, as of the last answer, comes up more.
  function pick(done: Rep[] = []): Rep | undefined {
    const last = done.at(-1)?.kind
    const kinds = kind
      ? [kind]
      : (['job', ...DRILLS_ON[mix!]] as DrillKind[])
          .filter((option) => option === 'job' || ready.has(option))
          .map((option) => ({ option, order: option === last ? 2 : Math.random() }))
          .sort((a, b) => a.order - b.order)
          .map(({ option }) => option)
    const missed = toughest(useReps.getState().reps)
    for (const option of kinds) {
      const again = missed.filter((miss) => miss.kind === option && (!miss.group || isGroupOf(miss.group, who))).map(({ id }) => id)
      const rep = nextRep(option, plays, { only, who, done, again })
      if (rep) return rep
    }
    return undefined
  }
  const [first, setFirst] = useState(() => pick())
  const [answers, setAnswers] = useState<Answered[]>()

  if (!first) return <NotFound />
  if (answers) {
    return (
      <DrillSummary
        title={kind ? DRILLS[kind].title : MIXES[mix!].title}
        answers={answers}
        back={back}
        onAgain={() => {
          setFirst(pick(answers.slice(-1).map(({ rep }) => rep)))
          setAnswers(undefined)
        }}
      />
    )
  }
  return <Drill first={first} total={kind ? repsIn(kind) : REPS} next={(done) => pick(done) ?? done[done.length - 1]} onFinish={setAnswers} onClose={() => navigate(back)} />
}
