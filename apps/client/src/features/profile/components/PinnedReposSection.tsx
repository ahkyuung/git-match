import { useState } from 'react'

import { Alert, Button, Checkbox, Loader, Stack, Text, Title } from '@mantine/core'

import type { IRepoResponse } from '@/lib/api/contract.interface'
import { PINNED_REPO_MAX } from '@/lib/domain.constant'

import { useReadRepos } from '../api/useReadRepos'
import { useUpdatePinnedRepos } from '../api/useUpdatePinnedRepos'
import { toErrorMessages } from '../profile.util'

interface IPinnedReposFormProps {
  repos: IRepoResponse[]
}

export default function PinnedReposSection() {
  const { data: repos, error, isPending } = useReadRepos()

  return (
    <Stack component='section' aria-labelledby='pinned-repos-title'>
      <Title order={2} size='h3' id='pinned-repos-title'>
        대표 프로젝트
      </Title>
      {isPending ? <Loader aria-label='레포 불러오는 중' /> : null}
      {error ? <Alert color='red'>{error.message}</Alert> : null}
      {repos ? <PinnedReposForm repos={repos} /> : null}
    </Stack>
  )
}

function PinnedReposForm({ repos }: IPinnedReposFormProps) {
  // 레포 목록은 pinned가 먼저 오므로 처음 선택 순서가 저장된 순서와 같음
  const [pickedIds, setPickedIds] = useState(() => repos.filter(repo => repo.isPinned).map(repo => repo.id))
  const { mutate, isPending, isSuccess, error, reset } = useUpdatePinnedRepos()

  // 다시 불러온 목록에서 사라진 레포는 해제할 방법이 없고 서버도 거절하므로 선택에서 뺌
  const selectedIds = pickedIds.filter(id => repos.some(repo => repo.id === id))
  const isFull = selectedIds.length >= PINNED_REPO_MAX

  const handleToggle = (repoId: number, checked: boolean) => {
    reset()
    setPickedIds(checked ? [...selectedIds, repoId] : selectedIds.filter(id => id !== repoId))
  }

  const handleSaveClick = () => {
    mutate(selectedIds)
  }

  if (repos.length === 0) return <Text>동기화된 공개 레포가 없습니다</Text>

  return (
    <Stack>
      <Text size='sm'>
        최대 {PINNED_REPO_MAX}개까지 고를 수 있습니다 ({selectedIds.length}/{PINNED_REPO_MAX})
      </Text>
      {isFull ? <Text size='sm'>{PINNED_REPO_MAX}개를 모두 골랐습니다. 다른 레포를 고르려면 먼저 선택을 해제해 주세요.</Text> : null}
      {repos.map(repo => {
        const isChecked = selectedIds.includes(repo.id)

        return (
          <Checkbox
            key={repo.id}
            label={repo.name}
            description={repo.description}
            checked={isChecked}
            disabled={isFull && !isChecked}
            onChange={event => handleToggle(repo.id, event.currentTarget.checked)}
          />
        )
      })}
      {error ? (
        <Alert color='red'>
          {toErrorMessages(error).map(message => (
            <Text key={message}>{message}</Text>
          ))}
        </Alert>
      ) : null}
      {isSuccess ? <Text role='status'>대표 프로젝트를 저장했습니다</Text> : null}
      <Button onClick={handleSaveClick} disabled={isPending}>
        {isPending ? '저장 중…' : '대표 프로젝트 저장'}
      </Button>
    </Stack>
  )
}
