import { screen, waitFor } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import AppRoutes from '@/app/AppRoutes'
import { createMe } from '@/test/fixtures'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import OnboardingPage from './OnboardingPage'

interface IFormAnswers {
  displayName?: string
  birthYear?: string
}

type TUser = ReturnType<typeof renderWithProviders>['user']

const renderPage = () => renderWithProviders(<OnboardingPage />, { initialPath: '/onboarding' })

const fillValidForm = async (user: TUser, { displayName = '김개발', birthYear = '1996' }: IFormAnswers = {}) => {
  await user.type(await screen.findByLabelText('표시 이름'), displayName)
  await user.selectOptions(screen.getByLabelText('성별'), '여성')
  await user.click(screen.getByRole('checkbox', { name: '남성' }))
  await user.type(screen.getByLabelText('출생연도'), birthYear)
  await user.selectOptions(screen.getByLabelText('지역'), '서울')
}

const respondInvalidInput = (path: string, message: string) =>
  HttpResponse.json({ statusCode: 400, code: 'INVALID_INPUT', message: '입력값을 확인해 주세요', issues: [{ path, message }] }, { status: 400 })

describe('OnboardingPage', () => {
  beforeEach(() => {
    // 나이 검증이 올해를 기준으로 하므로 날짜만 고정함. 타이머까지 멈추면 입력·요청 대기가 끝나지 않음
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 5, 15))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('프로필을 제출하면 저장 응답의 내 정보로 곧바로 카드 화면에 들어간다', async () => {
    server.use(
      http.get('/api/users/me', () => HttpResponse.json(createMe({ status: 'onboarding', profile: null })), { once: true }),
      // 저장 응답을 캐시에 넣지 않으면 재조회가 끝날 때까지 온보딩으로 되돌아가므로, 재조회를 끝내지 않아 그 차이가 화면에 남게 함
      http.get('/api/users/me', async () => {
        await delay('infinite')
        return HttpResponse.json(createMe())
      }),
      http.put('/api/users/me/profile', () => HttpResponse.json(createMe())),
      http.get('/api/cards', () => HttpResponse.json([]))
    )
    const { user } = renderWithProviders(<AppRoutes />, { initialPath: '/onboarding' })

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    expect(await screen.findByRole('heading', { name: '카드' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: '온보딩' })).not.toBeInTheDocument()
  })

  it('프로필을 제출하면 입력한 값을 저장 요청으로 보낸다', async () => {
    let body: unknown = null
    server.use(
      http.put('/api/users/me/profile', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(createMe())
      })
    )
    const { user } = renderPage()

    await fillValidForm(user)
    await user.type(screen.getByLabelText('한 줄 소개'), '안녕하세요')
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() =>
      expect(body).toEqual({
        displayName: '김개발',
        gender: 'female',
        preferredGenders: ['male'],
        birthYear: 1996,
        region: 'seoul',
        bio: '안녕하세요',
        ageMin: 19,
        ageMax: 99,
        isSameRegionOnly: false,
      })
    )
  })

  it('표시 이름의 앞뒤 공백은 빼고 보낸다', async () => {
    let body: unknown = null
    server.use(
      http.put('/api/users/me/profile', async ({ request }) => {
        body = await request.json()
        return HttpResponse.json(createMe())
      })
    )
    const { user } = renderPage()

    await fillValidForm(user, { displayName: '  김개발 ' })
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() => expect(body).toMatchObject({ displayName: '김개발' }))
  })

  it('표시 이름이 공백을 빼고 2자 미만이면 필드 오류를 보여주고 요청을 보내지 않는다', async () => {
    let isRequested = false
    server.use(
      http.put('/api/users/me/profile', () => {
        isRequested = true
        return HttpResponse.json(createMe())
      })
    )
    const { user } = renderPage()

    await fillValidForm(user, { displayName: ' a ' })
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() => expect(screen.getByLabelText('표시 이름')).toHaveAccessibleDescription('표시 이름은 2자 이상이어야 합니다'))
    expect(isRequested).toBe(false)
  })

  it.each([
    ['만 18세가 되는 2008', '2008', '만 19세 이상만 가입할 수 있습니다'],
    ['만 100세가 되는 1926', '1926', '만 99세 이하만 가입할 수 있습니다'],
  ])('출생연도가 %s이면 필드 오류를 보여주고 요청을 보내지 않는다', async (_, birthYear, message) => {
    let isRequested = false
    server.use(
      http.put('/api/users/me/profile', () => {
        isRequested = true
        return HttpResponse.json(createMe())
      })
    )
    const { user } = renderPage()

    await fillValidForm(user, { birthYear })
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() => expect(screen.getByLabelText('출생연도')).toHaveAccessibleDescription(message))
    expect(isRequested).toBe(false)
  })

  it('필수 값이 비어 있으면 각 필드에 오류를 붙인다', async () => {
    const { user } = renderPage()

    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() => expect(screen.getByLabelText('표시 이름')).toHaveAccessibleDescription('표시 이름은 2자 이상이어야 합니다'))
    expect(screen.getByLabelText('성별')).toHaveAccessibleDescription('성별을 선택해 주세요')
    expect(screen.getByLabelText('출생연도')).toHaveAccessibleDescription('출생연도를 숫자로 입력해 주세요')
    expect(screen.getByLabelText('지역')).toHaveAccessibleDescription('지역을 선택해 주세요')
  })

  it('만나고 싶은 성별을 고르지 않으면 오류를 그 묶음의 설명으로 연결한다', async () => {
    const { user } = renderPage()

    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() =>
      expect(screen.getByRole('group', { name: '만나고 싶은 성별' })).toHaveAccessibleDescription('만나고 싶은 성별을 1개 이상 선택해 주세요')
    )
  })

  it('최소 나이가 최대 나이보다 크면 최대 나이 필드에만 오류를 붙인다', async () => {
    const { user } = renderPage()

    await fillValidForm(user)
    await user.clear(screen.getByLabelText('원하는 최소 나이'))
    await user.type(screen.getByLabelText('원하는 최소 나이'), '40')
    await user.clear(screen.getByLabelText('원하는 최대 나이'))
    await user.type(screen.getByLabelText('원하는 최대 나이'), '30')
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() => expect(screen.getByLabelText('원하는 최대 나이')).toHaveAccessibleDescription('최대 나이는 최소 나이 이상이어야 합니다'))
    expect(screen.getByLabelText('원하는 최소 나이')).toBeValid()
  })

  it.each([
    ['displayName', () => screen.getByLabelText('표시 이름')],
    ['gender', () => screen.getByLabelText('성별')],
    ['preferredGenders', () => screen.getByRole('group', { name: '만나고 싶은 성별' })],
    ['preferredGenders.0', () => screen.getByRole('group', { name: '만나고 싶은 성별' })],
    ['birthYear', () => screen.getByLabelText('출생연도')],
    ['region', () => screen.getByLabelText('지역')],
    ['bio', () => screen.getByLabelText('한 줄 소개')],
    ['ageMin', () => screen.getByLabelText('원하는 최소 나이')],
    ['ageMax', () => screen.getByLabelText('원하는 최대 나이')],
    ['isSameRegionOnly', () => screen.getByRole('checkbox', { name: '같은 지역만 보기' })],
  ])('서버 issue의 path가 %s이면 그 필드의 설명으로 붙이고 폼 위 알림은 띄우지 않는다', async (path, getField) => {
    server.use(http.put('/api/users/me/profile', () => respondInvalidInput(path, '서버가 거절한 값입니다')))
    const { user } = renderPage()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() => expect(getField()).toHaveAccessibleDescription('서버가 거절한 값입니다'))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('서버 issue의 path가 폼에 없는 필드면 폼 위 알림으로 보여준다', async () => {
    server.use(http.put('/api/users/me/profile', () => respondInvalidInput('nickname', '서버가 거절한 값입니다')))
    const { user } = renderPage()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('서버가 거절한 값입니다')
  })

  it('서버가 입력을 거절해도 입력값은 유지된다', async () => {
    server.use(http.put('/api/users/me/profile', () => respondInvalidInput('displayName', '이미 사용 중인 이름입니다')))
    const { user } = renderPage()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    expect(await screen.findByText('이미 사용 중인 이름입니다')).toBeInTheDocument()
    expect(screen.getByLabelText('표시 이름')).toHaveValue('김개발')
    expect(screen.getByLabelText('출생연도')).toHaveValue(1996)
  })

  it('필드에 붙일 수 없는 오류는 폼 위 알림으로 보여준다', async () => {
    server.use(
      http.put('/api/users/me/profile', () =>
        HttpResponse.json({ statusCode: 500, code: 'INTERNAL', message: '서버 오류가 발생했습니다' }, { status: 500 })
      )
    )
    const { user } = renderPage()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('서버 오류가 발생했습니다')
    expect(screen.getByLabelText('출생연도')).toHaveValue(1996)
  })

  it('요청 중에는 제출 버튼이 비활성화된다', async () => {
    server.use(
      http.put('/api/users/me/profile', async () => {
        await delay('infinite')
        return HttpResponse.json(createMe())
      })
    )
    const { user } = renderPage()

    await fillValidForm(user)
    await user.click(screen.getByRole('button', { name: '시작하기' }))

    await waitFor(() => expect(screen.getByRole('button', { name: '저장 중…' })).toBeDisabled())
  })
})
