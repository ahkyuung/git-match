import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { GITHUB_LOGIN_URL } from '@/lib/api/api.constant'
import { renderWithProviders } from '@/test/renderWithProviders'

import LoginPage from './LoginPage'
import { OAUTH_ERROR_MESSAGE, OAUTH_ERRORS } from './LoginPage.constant'

describe('LoginPage', () => {
  it('로그인 버튼은 GitHub 로그인 주소로 이동한다', () => {
    renderWithProviders(<LoginPage />, { initialPath: '/login' })

    expect(screen.getByRole('link', { name: 'GitHub로 로그인' })).toHaveAttribute('href', GITHUB_LOGIN_URL)
  })

  it('error 값이 없으면 오류 알림을 보여주지 않는다', () => {
    renderWithProviders(<LoginPage />, { initialPath: '/login' })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it.each(OAUTH_ERRORS.map(error => [error, OAUTH_ERROR_MESSAGE[error]]))('error가 %s이면 "%s" 알림을 보여준다', (error, message) => {
    renderWithProviders(<LoginPage />, { initialPath: `/login?error=${error}` })

    expect(screen.getByRole('alert')).toHaveTextContent(message)
  })

  it('모르는 error 값이면 오류 알림을 보여주지 않는다', () => {
    renderWithProviders(<LoginPage />, { initialPath: '/login?error=unknown' })

    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })
})
