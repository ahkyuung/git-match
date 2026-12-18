import { Alert, Button, Center, Stack, Title } from '@mantine/core'
import { useSearchParams } from 'react-router-dom'

import { GITHUB_LOGIN_URL } from '@/lib/api/api.constant'
import type { Nullable } from '@/lib/types'

import { OAUTH_ERROR_MESSAGE, OAUTH_ERRORS, type TOauthError } from './LoginPage.constant'

const isOauthError = (value: Nullable<string>): value is TOauthError => OAUTH_ERRORS.some(oauthError => oauthError === value)

export default function LoginPage() {
  const [searchParams] = useSearchParams()

  const error = searchParams.get('error')
  const errorMessage = isOauthError(error) ? OAUTH_ERROR_MESSAGE[error] : null

  return (
    <Center h='100vh'>
      <Stack align='center'>
        <Title order={1}>git-match</Title>
        {errorMessage ? (
          <Alert color='red' title='로그인하지 못했습니다'>
            {errorMessage}
          </Alert>
        ) : null}
        <Button component='a' href={GITHUB_LOGIN_URL}>
          GitHub로 로그인
        </Button>
      </Stack>
    </Center>
  )
}
