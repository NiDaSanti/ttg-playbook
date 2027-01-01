import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { isGroupOf, nextRep, type Rep } from '../../engine/drill'
import { toughest } from '../../engine/repStats'
import { orderFor, skillsOf } from '../../engine/report'
import { useReps } from '../../store/reps'
import { groupSchema } from '../../types/play'
import { drillKindSchema, type DrillKind } from '../../types/rep'
import { NotFound } from '../NotFound'
import { Drill } from './Drill'
import { DrillSummary, type Answered } from './DrillSummary'
import { DRILLS, REPS } from './drills'
import { usePracticePlays } from './usePlays'
import { usePracticing } from './usePracticing'

export function DrillPage() {
  const { kind: name } = useParams()
  const kind = drillKindSchema.safeParse(name).data
  return kind || name === 'mine' ? <DrillSet key={name} kind={kind} /> : <NotFound />
}

// One set of reps, then how it went. With no kind, it's a set for whoever is practicing: what
// their position does, with what they're weak at coming up more.
function DrillSet({ kind }: { kind?: DrillKind }) {
  const { plays, one, only, asked, mine, repsIn } = usePracticePlays()
  const { player } = usePracticing()
  const navigate = useNavigate()
  const back = one ? `/train?play=${one.id}` : '/train'
  const who = player && !one ? player.group : asked
  const eyes = kind && !player ? undefined : groupSchema.safeParse(who).data

  // What's still being missed, as of the last answer, comes up more.
  function pick(done: Rep[] = []): Rep | undefined {
    const reps = useReps.getState().reps.filter(({ playerId }) => playerId === player?.id)
    const kinds = kind ? [kind] : orderFor(skillsOf(reps, who).filter((skill) => mine.includes(skill.kind)), done.at(-1)?.kind)
    const missed = toughest(reps)
    for (const option of kinds) {
      const again = missed.filter((miss) => miss.kind === option && (!miss.group || isGroupOf(miss.group, who))).map(({ id }) => id)
      const rep = nextRep(option, plays, { only, who, eyes, done, again })
      if (rep) return rep
    }
    return undefined
  }
  const [first, setFirst] = useState(() => pick())
  const [answers, setAnswers] = useState<Answered[]>()

  if (!first) return <NotFound />
  const title = kind ? DRILLS[kind].title : player ? `${player.name}’s practice` : 'Your practice'
  if (answers) {
    return (
      <DrillSummary
        title={title}
        player={player?.name}
        answers={answers}
        back={back}
        onAgain={() => {
          setFirst(pick(answers.slice(-1).map(({ rep }) => rep)))
          setAnswers(undefined)
        }}
      />
    )
  }
  const total = kind ? repsIn(kind) : mine.length === 1 ? repsIn(mine[0]) : REPS
  return (
    <Drill first={first} total={total} playerId={player?.id} next={(done) => pick(done) ?? done[done.length - 1]} onFinish={setAnswers} onClose={() => navigate(back)} />
  )
}
