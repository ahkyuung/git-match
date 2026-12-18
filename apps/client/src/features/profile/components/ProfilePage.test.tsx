import { screen, waitFor, within } from '@testing-library/react'
import { HttpResponse, http } from 'msw'
import { describe, expect, it } from 'vitest'

import AppRoutes from '@/app/AppRoutes'
import { GITHUB_LOGIN_URL, type TErrorCode } from '@/lib/api/api.constant'
import type { IBlockResponse, IErrorIssue, IErrorResponse, IMeResponse, IRepoResponse } from '@/lib/api/contract.interface'
import { BLOCKED_FIRST } from '@/test/blocks.constant'
import { createMe } from '@/test/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import ProfilePage from './ProfilePage'

interface IRenderPageOptions {
  me?: IMeResponse
  repos?: IRepoResponse[]
  blocks?: IBlockResponse[]
}

const createRepo = (id: number, overrides: Partial<IRepoResponse> = {}): IRepoResponse => ({
  id,
  name: `repo-${id}`,
  description: null,
  url: `https://github.com/octocat/repo-${id}`,
  primaryLanguage: 'TypeScript',
  stars: 0,
  isPinned: false,
  ...overrides,
})

const respondError = (statusCode: number, code: TErrorCode, message: string, issues?: IErrorIssue[]) =>
  HttpResponse.json({ statusCode, code, message, issues } satisfies IErrorResponse, { status: statusCode })

const renderPage = ({ me = createMe(), repos = [], blocks = [] }: IRenderPageOptions = {}) => {
  server.use(
    http.get('/api/users/me', () => HttpResponse.json(me)),
    http.get('/api/users/me/repos', () => HttpResponse.json(repos)),
    http.get('/api/blocks', () => HttpResponse.json(blocks))
  )

  return renderWithProviders(<ProfilePage />, { initialPath: '/profile' })
}

describe('ProfilePage', () => {
  it('저장된 프로필, 관심사, 언어를 채워서 보여준다', async () => {
    renderPage({ me: createMe({ languages: [{ name: 'TypeScript', percentage: 72 }], interests: ['react', 'nest'] }) })

    expect(await screen.findByDisplayValue('김개발')).toBeInTheDocument()
    expect(screen.getByLabelText('성별')).toHaveValue('female')
    expect(screen.getByRole('checkbox', { name: '남성' })).toBeChecked()
    expect(screen.getByLabelText('출생연도')).toHaveValue(1996)
    expect(screen.getByLabelText('지역')).toHaveValue('seoul')
    expect(screen.getByLabelText('한 줄 소개')).toHaveValue('타입스크립트를 좋아합니다')
    expect(screen.getByText('TypeScript 72%')).toBeInTheDocument()
    expect(screen.getByText('react')).toBeInTheDocument()
    expect(screen.getByText('nest')).toBeInTheDocument()
  })

  it('차단한 사용자 목록을 보여준다', async () => {
    renderPage({ blocks: [BLOCKED_FIRST] })

    const section = (await screen.findByRole('heading', { name: '차단한 사용자' })).closest('section')
    if (!section) throw new Error('차단한 사용자 영역을 찾을 수 없습니다')

    expect(await within(section).findByText(BLOCKED_FIRST.displayName)).toBeInTheDocument()
  })

  describe('기본 정보', () => {
    it('프로필을 고쳐 저장하면 요청을 보내고 저장 안내를 보여준다', async () => {
      let body: unknown = null
      const { user } = renderPage()
      server.use(
        http.put('/api/users/me/profile', async ({ request }) => {
          body = await request.json()
          return HttpResponse.json(createMe())
        })
      )

      const nameInput = await screen.findByLabelText('표시 이름')
      await user.clear(nameInput)
      await user.type(nameInput, '박코딩')
      await user.click(screen.getByRole('button', { name: '저장' }))

      expect(await screen.findByText('프로필을 저장했습니다')).toBeInTheDocument()
      expect(body).toMatchObject({ displayName: '박코딩', region: 'seoul' })
    })

    it('저장에 성공한 뒤 다시 한 저장이 실패하면 저장 안내를 지우고 오류를 보여준다', async () => {
      const { user } = renderPage()
      server.use(
        http.put('/api/users/me/profile', () => HttpResponse.json(createMe()), { once: true }),
        http.put('/api/users/me/profile', () => respondError(500, 'INTERNAL', '서버 오류가 발생했습니다'))
      )

      await user.click(await screen.findByRole('button', { name: '저장' }))
      await screen.findByText('프로필을 저장했습니다')
      await user.click(screen.getByRole('button', { name: '저장' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류가 발생했습니다')
      expect(screen.queryByText('프로필을 저장했습니다')).not.toBeInTheDocument()
    })

    it('저장에 성공한 뒤 잘못된 값으로 다시 제출하면 저장 안내를 지우고 필드 오류를 보여준다', async () => {
      const { user } = renderPage()
      server.use(http.put('/api/users/me/profile', () => HttpResponse.json(createMe())))

      await user.click(await screen.findByRole('button', { name: '저장' }))
      await screen.findByText('프로필을 저장했습니다')
      await user.clear(screen.getByLabelText('표시 이름'))
      await user.click(screen.getByRole('button', { name: '저장' }))

      await waitFor(() => expect(screen.getByLabelText('표시 이름')).toHaveAccessibleDescription('표시 이름은 2자 이상이어야 합니다'))
      expect(screen.queryByText('프로필을 저장했습니다')).not.toBeInTheDocument()
    })
  })

  describe('대표 프로젝트', () => {
    const repos = Array.from({ length: 8 }, (_, index) => createRepo(index + 1))

    it('7번째 레포는 선택할 수 없다', async () => {
      const { user } = renderPage({ repos })

      for (const id of [1, 2, 3, 4, 5, 6]) {
        await user.click(await screen.findByRole('checkbox', { name: `repo-${id}` }))
      }

      expect(screen.getByRole('checkbox', { name: 'repo-7' })).toBeDisabled()
      expect(screen.getByText(/6개를 모두 골랐습니다/)).toBeInTheDocument()

      await user.click(screen.getByRole('checkbox', { name: 'repo-1' }))

      expect(screen.getByRole('checkbox', { name: 'repo-7' })).toBeEnabled()
    })

    it('고른 순서대로 저장한다', async () => {
      let body: unknown = null
      const { user } = renderPage({ repos: [createRepo(5, { isPinned: true }), ...repos.filter(repo => repo.id !== 5)] })
      server.use(
        http.put('/api/users/me/pinned-repos', async ({ request }) => {
          body = await request.json()
          return HttpResponse.json([])
        })
      )

      expect(await screen.findByRole('checkbox', { name: 'repo-5' })).toBeChecked()
      await user.click(screen.getByRole('checkbox', { name: 'repo-3' }))
      await user.click(screen.getByRole('checkbox', { name: 'repo-1' }))
      await user.click(screen.getByRole('button', { name: '대표 프로젝트 저장' }))

      expect(await screen.findByText('대표 프로젝트를 저장했습니다')).toBeInTheDocument()
      expect(body).toEqual({ repoIds: [5, 3, 1] })
    })

    it('GitHub을 다시 불러와 고른 레포가 사라지면 선택 수와 저장 요청에서 빠진다', async () => {
      let body: unknown = null
      let isSynced = false
      const { user } = renderPage()
      server.use(
        http.get('/api/users/me/repos', () =>
          HttpResponse.json(isSynced ? [createRepo(1), createRepo(2)] : [createRepo(5, { isPinned: true }), createRepo(1), createRepo(2)])
        ),
        http.post('/api/github/sync', () => {
          isSynced = true
          return HttpResponse.json({ lastSyncedAt: '2026-10-04T09:30:00.000Z' })
        }),
        http.put('/api/users/me/pinned-repos', async ({ request }) => {
          body = await request.json()
          return HttpResponse.json([])
        })
      )

      expect(await screen.findByRole('checkbox', { name: 'repo-5' })).toBeChecked()
      await user.click(screen.getByRole('button', { name: 'GitHub 다시 불러오기' }))
      await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'repo-5' })).not.toBeInTheDocument())
      await user.click(screen.getByRole('checkbox', { name: 'repo-1' }))
      await user.click(screen.getByRole('button', { name: '대표 프로젝트 저장' }))

      expect(screen.getByText(/\(1\/6\)/)).toBeInTheDocument()
      await waitFor(() => expect(body).toEqual({ repoIds: [1] }))
    })

    it('서버가 레포별 사유를 돌려주면 그 문구를 보여준다', async () => {
      const { user } = renderPage({ repos })
      server.use(
        http.put('/api/users/me/pinned-repos', () =>
          respondError(400, 'INVALID_INPUT', '입력값을 확인해 주세요', [{ path: 'repoIds.0', message: '내 공개 레포만 고를 수 있습니다' }])
        )
      )

      await user.click(await screen.findByRole('checkbox', { name: 'repo-1' }))
      await user.click(screen.getByRole('button', { name: '대표 프로젝트 저장' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('내 공개 레포만 고를 수 있습니다')
    })

    it('저장에 성공한 뒤 다시 한 저장이 실패하면 저장 안내를 지우고 오류를 보여준다', async () => {
      const { user } = renderPage({ repos })
      server.use(
        http.put('/api/users/me/pinned-repos', () => HttpResponse.json([]), { once: true }),
        http.put('/api/users/me/pinned-repos', () => respondError(500, 'INTERNAL', '서버 오류가 발생했습니다'))
      )

      await user.click(await screen.findByRole('button', { name: '대표 프로젝트 저장' }))
      await screen.findByText('대표 프로젝트를 저장했습니다')
      await user.click(screen.getByRole('button', { name: '대표 프로젝트 저장' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류가 발생했습니다')
      expect(screen.queryByText('대표 프로젝트를 저장했습니다')).not.toBeInTheDocument()
    })
  })

  describe('관심사', () => {
    it('제안을 눌러 추가하고 삭제한 뒤 저장하면 이름 목록을 보낸다', async () => {
      let body: unknown = null
      const { user } = renderPage({ me: createMe({ interests: ['react', 'nest'] }) })
      server.use(
        http.get('/api/interests', ({ request }) => {
          const query = new URL(request.url).searchParams.get('query')
          return HttpResponse.json(query === 'ty' ? ['typescript', 'typeorm'] : [])
        }),
        http.put('/api/users/me/interests', async ({ request }) => {
          body = await request.json()
          return HttpResponse.json(['react', 'typescript', 'go'])
        })
      )

      await user.type(await screen.findByLabelText('관심사 입력'), 'ty')
      await user.click(await screen.findByRole('button', { name: 'typescript' }))
      await user.type(screen.getByLabelText('관심사 입력'), '  Go {Enter}')
      await user.click(screen.getByRole('button', { name: 'nest 삭제' }))
      await user.click(screen.getByRole('button', { name: '관심사 저장' }))

      expect(await screen.findByText('관심사를 저장했습니다')).toBeInTheDocument()
      expect(body).toEqual({ names: ['react', 'typescript', 'go'] })
    })

    it('빈 입력란에 들어가면 많이 쓰인 관심사 중 아직 고르지 않은 것을 제안한다', async () => {
      const { user } = renderPage({ me: createMe({ interests: ['react'] }) })
      server.use(
        http.get('/api/interests', ({ request }) => {
          const query = new URL(request.url).searchParams.get('query')
          return HttpResponse.json(query === '' ? ['react', 'typescript', 'nestjs'] : [])
        })
      )

      await user.click(await screen.findByLabelText('관심사 입력'))

      expect(await screen.findByRole('button', { name: 'typescript' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'nestjs' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'react' })).not.toBeInTheDocument()
    })

    it('30자를 넘으면 추가하지 않고 오류를 보여준다', async () => {
      const { user } = renderPage()
      server.use(http.get('/api/interests', () => HttpResponse.json([])))

      await user.type(await screen.findByLabelText('관심사 입력'), `${'a'.repeat(31)}{Enter}`)

      expect(screen.getByText('관심사는 30자 이하여야 합니다')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: `${'a'.repeat(31)} 삭제` })).not.toBeInTheDocument()
    })

    it('10개가 차면 더 추가하지 않고 오류를 보여준다', async () => {
      const interests = Array.from({ length: 10 }, (_, index) => `tag${index}`)
      const { user } = renderPage({ me: createMe({ interests }) })
      server.use(http.get('/api/interests', () => HttpResponse.json([])))

      await user.type(await screen.findByLabelText('관심사 입력'), 'extra{Enter}')

      expect(screen.getByText('관심사는 최대 10개까지 고를 수 있습니다')).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'extra 삭제' })).not.toBeInTheDocument()
    })

    it('서버가 관심사별 사유를 돌려주면 그 문구를 보여준다', async () => {
      const { user } = renderPage()
      server.use(
        http.put('/api/users/me/interests', () =>
          respondError(400, 'INVALID_INPUT', '입력값을 확인해 주세요', [{ path: 'names.0', message: '쓸 수 없는 관심사입니다' }])
        )
      )

      await user.click(await screen.findByRole('button', { name: '관심사 저장' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('쓸 수 없는 관심사입니다')
    })

    it('저장에 성공한 뒤 다시 한 저장이 실패하면 저장 안내를 지우고 오류를 보여준다', async () => {
      const { user } = renderPage()
      server.use(
        http.put('/api/users/me/interests', () => HttpResponse.json(['react']), { once: true }),
        http.put('/api/users/me/interests', () => respondError(500, 'INTERNAL', '서버 오류가 발생했습니다'))
      )

      await user.click(await screen.findByRole('button', { name: '관심사 저장' }))
      await screen.findByText('관심사를 저장했습니다')
      await user.click(screen.getByRole('button', { name: '관심사 저장' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류가 발생했습니다')
      expect(screen.queryByText('관심사를 저장했습니다')).not.toBeInTheDocument()
    })
  })

  describe('GitHub 다시 불러오기', () => {
    it('성공하면 새 동기화 시각을 보여준다', async () => {
      const syncedAt = '2026-10-04T09:30:00.000Z'
      const { user } = renderPage()
      server.use(http.post('/api/github/sync', () => HttpResponse.json({ lastSyncedAt: syncedAt })))

      await user.click(await screen.findByRole('button', { name: 'GitHub 다시 불러오기' }))

      await waitFor(() => expect(screen.getByText(`마지막 동기화: ${new Date(syncedAt).toLocaleString('ko-KR')}`)).toBeInTheDocument())
    })

    it('429이면 10분에 한 번만 가능하다는 안내를 보여준다', async () => {
      const { user } = renderPage()
      server.use(http.post('/api/github/sync', () => respondError(429, 'RATE_LIMITED', '요청이 너무 많습니다')))

      await user.click(await screen.findByRole('button', { name: 'GitHub 다시 불러오기' }))

      expect(await screen.findByText(/10분에 한 번만/)).toBeInTheDocument()
    })

    it('409이면 다시 로그인 링크를 보여준다', async () => {
      const { user } = renderPage()
      server.use(http.post('/api/github/sync', () => respondError(409, 'GITHUB_REAUTH_REQUIRED', '다시 로그인해 주세요')))

      await user.click(await screen.findByRole('button', { name: 'GitHub 다시 불러오기' }))

      expect(await screen.findByRole('link', { name: 'GitHub로 다시 로그인' })).toHaveAttribute('href', GITHUB_LOGIN_URL)
    })

    it('GitHub 연결이 없으면 처음부터 다시 로그인 링크를 보여준다', async () => {
      renderPage({ me: createMe({ isGithubLinked: false }) })

      expect(await screen.findByRole('link', { name: 'GitHub로 다시 로그인' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'GitHub 다시 불러오기' })).not.toBeInTheDocument()
    })
  })

  describe('계정 삭제', () => {
    it('확인하면 캐시된 내 정보를 버리고, 로그인 여부를 다시 확인한 뒤 로그인 화면으로 보낸다', async () => {
      let isDeleted = false
      let releaseRecheck = () => {}
      const recheckReleased = new Promise<void>(resolve => {
        releaseRecheck = resolve
      })
      server.use(
        http.get('/api/users/me', async () => {
          if (!isDeleted) return HttpResponse.json(createMe())

          // 삭제 뒤의 재확인을 붙잡아 두어, 캐시가 남아 있으면 그 사이 로그인된 화면이 보이는 차이가 드러나게 함
          await recheckReleased
          return respondError(401, 'UNAUTHORIZED', '로그인이 필요합니다')
        }),
        http.post('/api/auth/refresh', () => respondError(401, 'UNAUTHORIZED', '로그인이 필요합니다')),
        http.get('/api/users/me/repos', () => HttpResponse.json([])),
        http.delete('/api/users/me', () => {
          isDeleted = true
          return new HttpResponse(null, { status: 204 })
        })
      )
      const { user } = renderWithProviders(<AppRoutes />, { initialPath: '/profile' })

      await user.click(await screen.findByRole('button', { name: '계정 삭제' }))
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '삭제하기' }))

      expect(await screen.findByRole('status', { name: '불러오는 중' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '로그아웃' })).not.toBeInTheDocument()

      releaseRecheck()

      expect(await screen.findByRole('link', { name: 'GitHub로 로그인' })).toBeInTheDocument()
    })

    it('취소하면 삭제 요청을 보내지 않는다', async () => {
      let isDeleted = false
      const { user } = renderPage()
      server.use(
        http.delete('/api/users/me', () => {
          isDeleted = true
          return new HttpResponse(null, { status: 204 })
        })
      )

      await user.click(await screen.findByRole('button', { name: '계정 삭제' }))
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '취소' }))

      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
      expect(isDeleted).toBe(false)
    })

    it('삭제가 실패하면 오류를 보여주고 화면에 머문다', async () => {
      const { user } = renderPage()
      server.use(http.delete('/api/users/me', () => respondError(500, 'INTERNAL', '서버 오류가 발생했습니다')))

      await user.click(await screen.findByRole('button', { name: '계정 삭제' }))
      await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: '삭제하기' }))

      expect(await within(screen.getByRole('dialog')).findByRole('alert')).toHaveTextContent('서버 오류가 발생했습니다')
    })
  })
})
