import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router'
import { nextRep } from '../../engine/drill'
import { drillKindSchema, type DrillKind } from '../../types/rep'
import { NotFound } from '../NotFound'
import { Drill } from './Drill'
import { DrillSummary, type Answered } from './DrillSummary'
import { usePlays } from './usePlays'

export function DrillPage() {
  const kind = drillKindSchema.safeParse(useParams().kind).data
  return kind ? <DrillSet key={kind} kind={kind} /> : <NotFound />
}

// One set of reps, then how it went.
function DrillSet({ kind }: { kind: DrillKind }) {
  const plays = usePlays()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const only = params.get('play') ?? undefined
  const back = only ? `/train?play=${only}` : '/train'
  const [first, setFirst] = useState(() => nextRep(kind, plays, { only }))
  const [answers, setAnswers] = useState<Answered[]>()

  if (!first) return <NotFound />
  if (answers) {
    return (
      <DrillSummary
        kind={kind}
        answers={answers}
        back={back}
        onAgain={() => {
          setFirst(nextRep(kind, plays, { only, last: answers.at(-1)?.rep }))
          setAnswers(undefined)
        }}
      />
    )
  }
  return (
    <Drill
      first={first}
      next={(last) => nextRep(kind, plays, { only, last }) ?? last}
      onFinish={setAnswers}
      onClose={() => navigate(back)}
    />
  )
}
