import { useState } from 'react'

import { Grid, Stack, Title } from '@mantine/core'
import { useQueryClient } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'

import ChatPanel from '@/features/chat/components/ChatPanel'
import type { IMatchSummaryResponse } from '@/lib/api/contract.interface'
import { ApiError } from '@/lib/api/http'

import { matchKeys } from '../api/matchKeys'
import { useReadMatch } from '../api/useReadMatch'
import MatchDetail from './MatchDetail'
import MatchNotFound from './MatchNotFound'

interface IMatchRoomProps {
  matchId: number
}

export default function MatchDetailPage() {
  const { id } = useParams()
  const matchId = Number(id)

  if (!Number.isInteger(matchId)) return <MatchNotFound />

  return (
    <Stack>
      <Title order={2}>대화</Title>
      {/* 다른 매칭으로 옮겨 가면 닫힘 표시가 따라가지 않도록 매칭마다 새로 만듦 */}
      <MatchRoom key={matchId} matchId={matchId} />
    </Stack>
  )
}

function MatchRoom({ matchId }: IMatchRoomProps) {
  const queryClient = useQueryClient()
  const { data: match, error } = useReadMatch(matchId)
  const [isClosed, setIsClosed] = useState(false)

  // 닫힌 매칭은 다시 불러왔을 때 404가 되지만 직전에 받은 상세는 남아 있음
  const isNotFound = error instanceof ApiError && error.statusCode === 404
  const isChatAvailable = match !== undefined && !isNotFound

  const handleRead = () => {
    queryClient.setQueryData<IMatchSummaryResponse[]>(matchKeys.list(), matches =>
      matches?.map(summary => (summary.id === matchId ? { ...summary, unreadCount: 0 } : summary))
    )
  }

  if (isClosed) return <MatchNotFound />

  return (
    <Grid>
      <Grid.Col span={{ base: 12, md: 5 }}>
        <MatchDetail matchId={matchId} />
      </Grid.Col>
      {isChatAvailable ? (
        <Grid.Col span={{ base: 12, md: 7 }}>
          <ChatPanel matchId={matchId} partner={match.partner} onRead={handleRead} onClosed={() => setIsClosed(true)} />
        </Grid.Col>
      ) : null}
    </Grid>
  )
}
