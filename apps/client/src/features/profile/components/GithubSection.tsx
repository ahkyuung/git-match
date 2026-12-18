import { Alert, Anchor, Button, Stack, Text, Title } from '@mantine/core'

import { GITHUB_LOGIN_URL } from '@/lib/api/api.constant'
import type { ILanguageResponse } from '@/lib/api/contract.interface'
import { ApiError } from '@/lib/api/http'
import type { Nullable } from '@/lib/types'

import { useSyncGithub } from '../api/useSyncGithub'
import { RATE_LIMIT_MESSAGE } from './GithubSection.constant'

interface IGithubSectionProps {
  languages: ILanguageResponse[]
  lastSyncedAt: Nullable<string>
  isGithubLinked: boolean
}

const formatSyncedAt = (value: string) => new Date(value).toLocaleString('ko-KR')

export default function GithubSection({ languages, lastSyncedAt, isGithubLinked }: IGithubSectionProps) {
  const { mutate, data, error, isPending } = useSyncGithub()

  const isReauthRequired = !isGithubLinked || (error instanceof ApiError && error.code === 'GITHUB_REAUTH_REQUIRED')
  const isRateLimited = error instanceof ApiError && error.code === 'RATE_LIMITED'
  const syncedAt = data?.lastSyncedAt ?? lastSyncedAt
  const otherError = error && !isReauthRequired && !isRateLimited ? error.message : null

  return (
    <Stack component='section' aria-labelledby='github-title'>
      <Title order={2} size='h3' id='github-title'>
        GitHub
      </Title>
      {languages.length === 0 ? <Text>불러온 언어가 없습니다</Text> : null}
      <Stack component='ul' gap={4} p={0} m={0} style={{ listStyle: 'none' }} aria-label='사용 언어'>
        {languages.map(language => (
          <li key={language.name}>
            {language.name} {language.percentage}%
          </li>
        ))}
      </Stack>
      <Text size='sm'>{syncedAt ? `마지막 동기화: ${formatSyncedAt(syncedAt)}` : '아직 동기화하지 않았습니다'}</Text>
      {isReauthRequired ? (
        <Alert color='yellow' title='GitHub 연결이 필요합니다'>
          <Anchor href={GITHUB_LOGIN_URL}>GitHub로 다시 로그인</Anchor>
        </Alert>
      ) : (
        <Button variant='default' disabled={isPending} onClick={() => mutate()}>
          GitHub 다시 불러오기
        </Button>
      )}
      {isRateLimited ? <Alert color='yellow'>{RATE_LIMIT_MESSAGE}</Alert> : null}
      {otherError ? <Alert color='red'>{otherError}</Alert> : null}
    </Stack>
  )
}
