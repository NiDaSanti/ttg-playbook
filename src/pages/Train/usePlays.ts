import { useMemo } from 'react'
import { playsFor } from '../../data/book'
import { draftToPlay } from '../../engine/draft'
import { useCustomPlays } from '../../store/customPlays'
import { useLeague } from '../../store/league'

// Every play this team can run, including the ones its coaches drew.
export function usePlays() {
  const drafts = useCustomPlays((state) => state.drafts)
  const { playersPerSide: teamSize, format } = useLeague((state) => state.league)
  return useMemo(() => playsFor(teamSize, drafts.map(draftToPlay), format), [drafts, teamSize, format])
}
