import { useMemo } from 'react'
import { usePractice } from '../../store/practice'
import { useReps } from '../../store/reps'
import { useTeammates } from '../../store/teammates'

// Who's practicing, and only their reps. Nobody picked means the reps with no name on them.
export function usePracticing() {
  const teammates = useTeammates((state) => state.teammates)
  const playerId = usePractice((state) => state.playerId)
  const all = useReps((state) => state.reps)
  const player = teammates.find(({ id }) => id === playerId)
  const reps = useMemo(() => all.filter((rep) => rep.playerId === player?.id), [all, player])
  return { teammates, player, reps, all }
}
