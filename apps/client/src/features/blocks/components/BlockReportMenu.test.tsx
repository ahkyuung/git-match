import { screen, within } from '@testing-library/react'
import { delay, HttpResponse, http } from 'msw'
import { describe, expect, it, vi } from 'vitest'

import { REPORT_DETAIL_MAX } from '@/lib/domain.constant'
import { ALREADY_REPORTED_BODY } from '@/test/blocks.constant'
import { renderWithProviders } from '@/test/renderWithProviders'
import { server } from '@/test/server'

import BlockReportMenu from './BlockReportMenu'

const USER_ID = 7

const renderMenu = () => {
  const onDone = vi.fn()
  const result = renderWithProviders(<BlockReportMenu userId={USER_ID} onDone={onDone} />)

  return { ...result, onDone }
}

const openReportModal = async (user: ReturnType<typeof renderMenu>['user']) => {
  await user.click(screen.getByRole('button', { name: '신고' }))

  return screen.findByRole('dialog')
}

describe('BlockReportMenu', () => {
  describe('차단', () => {
    it('확인하면 해당 사용자를 차단하고 끝났음을 알린다', async () => {
      let body: unknown = null
      server.use(
        http.post('/api/blocks', async ({ request }) => {
          body = await request.json()
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user, onDone } = renderMenu()

      await user.click(screen.getByRole('button', { name: '차단' }))
      await user.click(await screen.findByRole('button', { name: '차단하기' }))

      await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
      expect(body).toEqual({ userId: USER_ID })
    })

    it('확인 창에서 취소하면 아무것도 보내지 않는다', async () => {
      let called = false
      server.use(
        http.post('/api/blocks', () => {
          called = true
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user, onDone } = renderMenu()

      await user.click(screen.getByRole('button', { name: '차단' }))
      await user.click(await screen.findByRole('button', { name: '취소' }))

      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
      expect(called).toBe(false)
      expect(onDone).not.toHaveBeenCalled()
    })

    it('요청을 보내는 동안에는 버튼을 누를 수 없다', async () => {
      server.use(
        http.post('/api/blocks', async () => {
          await delay('infinite')
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user } = renderMenu()

      await user.click(screen.getByRole('button', { name: '차단' }))
      await user.click(await screen.findByRole('button', { name: '차단하기' }))

      expect(await screen.findByRole('button', { name: '차단하기' })).toBeDisabled()
      expect(screen.getByRole('button', { name: '취소' })).toBeDisabled()
    })

    it('실패하면 오류를 보여주고 끝났음을 알리지 않는다', async () => {
      server.use(
        http.post('/api/blocks', () =>
          HttpResponse.json({ statusCode: 404, code: 'NOT_FOUND', message: '사용자를 찾을 수 없습니다' }, { status: 404 })
        )
      )
      const { user, onDone } = renderMenu()

      await user.click(screen.getByRole('button', { name: '차단' }))
      await user.click(await screen.findByRole('button', { name: '차단하기' }))

      expect(await screen.findByRole('alert')).toHaveTextContent('사용자를 찾을 수 없습니다')
      expect(onDone).not.toHaveBeenCalled()
    })
  })

  describe('신고', () => {
    it('사유와 상세를 보내고 끝났음을 알린다', async () => {
      let body: unknown = null
      server.use(
        http.post('/api/reports', async ({ request }) => {
          body = await request.json()
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user, onDone } = renderMenu()

      const dialog = await openReportModal(user)
      await user.selectOptions(within(dialog).getByLabelText('사유'), 'harassment')
      await user.type(within(dialog).getByLabelText('상세 내용'), '불쾌한 메시지를 보냈습니다')
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
      expect(body).toEqual({ userId: USER_ID, reason: 'harassment', detail: '불쾌한 메시지를 보냈습니다' })
    })

    it('상세 없이 사유만으로도 보낼 수 있다', async () => {
      let body: unknown = null
      server.use(
        http.post('/api/reports', async ({ request }) => {
          body = await request.json()
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user, onDone } = renderMenu()

      const dialog = await openReportModal(user)
      await user.selectOptions(within(dialog).getByLabelText('사유'), 'spam')
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      await vi.waitFor(() => expect(onDone).toHaveBeenCalledTimes(1))
      expect(body).toEqual({ userId: USER_ID, reason: 'spam' })
    })

    it('사유를 고르지 않으면 요청 없이 안내한다', async () => {
      let called = false
      server.use(
        http.post('/api/reports', () => {
          called = true
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user } = renderMenu()

      const dialog = await openReportModal(user)
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      expect(await within(dialog).findByText('사유를 선택해 주세요')).toBeInTheDocument()
      expect(called).toBe(false)
    })

    it('상세가 최대 글자 수를 넘으면 요청 없이 안내하고, 글자 수를 센다', async () => {
      let called = false
      server.use(
        http.post('/api/reports', () => {
          called = true
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user } = renderMenu()

      const dialog = await openReportModal(user)
      expect(within(dialog).getByText(`0/${REPORT_DETAIL_MAX}`)).toBeInTheDocument()
      await user.selectOptions(within(dialog).getByLabelText('사유'), 'spam')
      await user.click(within(dialog).getByLabelText('상세 내용'))
      await user.paste('가'.repeat(REPORT_DETAIL_MAX + 1))
      expect(within(dialog).getByText(`${REPORT_DETAIL_MAX + 1}/${REPORT_DETAIL_MAX}`)).toBeInTheDocument()
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      expect(await within(dialog).findByText(`상세 내용은 ${REPORT_DETAIL_MAX}자 이하여야 합니다`)).toBeInTheDocument()
      expect(called).toBe(false)
    })

    it('이미 신고한 사용자면 그렇게 알려준다', async () => {
      server.use(http.post('/api/reports', () => HttpResponse.json(ALREADY_REPORTED_BODY, { status: 409 })))
      const { user, onDone } = renderMenu()

      const dialog = await openReportModal(user)
      await user.selectOptions(within(dialog).getByLabelText('사유'), 'spam')
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      expect(await within(dialog).findByRole('alert')).toHaveTextContent('이미 신고한 사용자입니다')
      expect(onDone).not.toHaveBeenCalled()
    })

    it('서버가 알려준 필드 오류를 해당 필드에 붙인다', async () => {
      server.use(
        http.post('/api/reports', () =>
          HttpResponse.json(
            {
              statusCode: 400,
              code: 'INVALID_INPUT',
              message: '입력을 확인해 주세요',
              issues: [{ path: 'detail', message: '허용되지 않는 내용입니다' }],
            },
            { status: 400 }
          )
        )
      )
      const { user } = renderMenu()

      const dialog = await openReportModal(user)
      await user.selectOptions(within(dialog).getByLabelText('사유'), 'other')
      await user.type(within(dialog).getByLabelText('상세 내용'), '내용')
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      expect(await within(dialog).findByText('허용되지 않는 내용입니다')).toBeInTheDocument()
      expect(within(dialog).getByLabelText('상세 내용')).toBeInvalid()
    })

    it('요청을 보내는 동안에는 신고 버튼을 누를 수 없다', async () => {
      server.use(
        http.post('/api/reports', async () => {
          await delay('infinite')
          return new HttpResponse(null, { status: 201 })
        })
      )
      const { user } = renderMenu()

      const dialog = await openReportModal(user)
      await user.selectOptions(within(dialog).getByLabelText('사유'), 'spam')
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))

      expect(await within(dialog).findByRole('button', { name: '신고하기' })).toBeDisabled()
    })

    it('닫았다 다시 열면 이전 입력과 오류를 지운다', async () => {
      const { user } = renderMenu()

      let dialog = await openReportModal(user)
      await user.click(within(dialog).getByRole('button', { name: '신고하기' }))
      await within(dialog).findByText('사유를 선택해 주세요')
      await user.click(within(dialog).getByRole('button', { name: '취소' }))
      dialog = await openReportModal(user)

      expect(within(dialog).queryByText('사유를 선택해 주세요')).not.toBeInTheDocument()
    })
  })
})
