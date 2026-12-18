import { useState } from 'react'

import { Alert, Anchor, Button, Center, Group, Loader, Modal, Stack, Text } from '@mantine/core'
import { useNavigate } from 'react-router-dom'

import ProfileCard from '@/components/ProfileCard'
import BlockReportMenu from '@/features/blocks/components/BlockReportMenu'
import { ApiError } from '@/lib/api/http'

import { useCloseMatchInCache } from '../api/useCloseMatchInCache'
import { useDeleteMatch } from '../api/useDeleteMatch'
import { useReadMatch } from '../api/useReadMatch'
import MatchNotFound from './MatchNotFound'

interface IMatchDetailProps {
  matchId: number
}

export default function MatchDetail({ matchId }: IMatchDetailProps) {
  const navigate = useNavigate()
  const { data: match, error, isPending } = useReadMatch(matchId)
  const { mutate: deleteMatch, isPending: isDeleting, error: deleteError } = useDeleteMatch()
  const closeMatchInCache = useCloseMatchInCache()
  const [isConfirmOpen, setIsConfirmOpen] = useState(false)

  if (isPending) {
    return (
      <Center>
        <Loader role='status' aria-label='불러오는 중' />
      </Center>
    )
  }

  if (error instanceof ApiError && error.statusCode === 404) return <MatchNotFound />

  if (!match) return <Alert color='red'>{error?.message}</Alert>

  const handleUnmatch = () => {
    deleteMatch(matchId, {
      onSuccess: () => navigate('/matches'),
      onSettled: () => setIsConfirmOpen(false),
    })
  }

  const handleBlockedOrReported = () => {
    closeMatchInCache(matchId)
    navigate('/matches')
  }

  return (
    <Stack>
      <ProfileCard card={match.card} linkedRepos={match.pinnedRepos} />
      <Group>
        <Anchor href={`https://github.com/${match.partner.githubLogin}`} target='_blank' rel='noreferrer'>
          GitHub 프로필 보기
        </Anchor>
        <Button color='red' variant='light' onClick={() => setIsConfirmOpen(true)}>
          매칭 해제
        </Button>
      </Group>
      <BlockReportMenu userId={match.partner.userId} onDone={handleBlockedOrReported} />
      {deleteError ? <Alert color='red'>{deleteError.message}</Alert> : null}

      <Modal opened={isConfirmOpen} onClose={() => setIsConfirmOpen(false)} title='매칭을 해제할까요?'>
        <Stack>
          <Text>해제하면 대화도 더 이상 볼 수 없습니다.</Text>
          <Group justify='flex-end'>
            <Button variant='default' onClick={() => setIsConfirmOpen(false)}>
              취소
            </Button>
            <Button color='red' loading={isDeleting} onClick={handleUnmatch}>
              해제하기
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  )
}
