import { useState } from 'react'

import { Alert, Button, Center, Group, Loader, Modal, Stack, Text, Title } from '@mantine/core'
import { Link } from 'react-router-dom'

import ProfileCard from '@/components/ProfileCard'
import BlockReportMenu from '@/features/blocks/components/BlockReportMenu'
import type { TReactionType } from '@/lib/domain.constant'
import type { Nullable } from '@/lib/types'

import { useCreateReaction } from '../api/useCreateReaction'
import { useReadCards } from '../api/useReadCards'
import { useRemoveCardFromCache } from '../api/useRemoveCardFromCache'
import { CARD_BATCH_SIZE } from './CardsPage.constant'

interface ICardDeckProps {
  onMatch: (matchId: number) => void
}

export default function CardsPage() {
  const [matchId, setMatchId] = useState<Nullable<number>>(null)

  return (
    <Stack>
      <Title order={2}>카드</Title>
      <CardDeck onMatch={setMatchId} />

      <Modal opened={matchId !== null} onClose={() => setMatchId(null)} title='매칭되었습니다'>
        <Stack>
          <Text>서로 좋아요를 눌렀습니다. 대화를 시작해 보세요.</Text>
          <Group justify='flex-end'>
            <Button variant='default' onClick={() => setMatchId(null)}>
              계속 보기
            </Button>
            <Button component={Link} to={`/matches/${matchId}`}>
              매칭으로 이동
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}

function CardDeck({ onMatch }: ICardDeckProps) {
  const { data: cards, error, isPending, isFetching, refetch } = useReadCards(CARD_BATCH_SIZE)
  const { mutate: react, isPending: isReacting, error: reactionError } = useCreateReaction()

  const removeCardFromCache = useRemoveCardFromCache()

  const card = cards?.[0]

  const handleReact = (userId: number, type: TReactionType) => {
    react(
      { userId, type },
      {
        onSuccess: result => {
          if (result.isMatched && result.matchId !== null) onMatch(result.matchId)
        },
      }
    )
  }

  if (card) {
    return (
      <>
        <ProfileCard card={card} />
        {reactionError ? <Alert color='red'>{reactionError.message}</Alert> : null}
        <Group>
          <Button disabled={isReacting} onClick={() => handleReact(card.userId, 'like')}>
            좋아요
          </Button>
          <Button variant='default' disabled={isReacting} onClick={() => handleReact(card.userId, 'pass')}>
            패스
          </Button>
        </Group>
        <BlockReportMenu userId={card.userId} onDone={() => removeCardFromCache(card.userId)} />
      </>
    )
  }

  if (isPending || isFetching) {
    return (
      <Center>
        <Loader role='status' aria-label='불러오는 중' />
      </Center>
    )
  }

  return (
    <Stack align='flex-start'>
      {error ? <Alert color='red'>{error.message}</Alert> : <Text>지금은 보여줄 카드가 없습니다</Text>}
      <Button onClick={() => refetch()}>다시 불러오기</Button>
    </Stack>
  )
}
