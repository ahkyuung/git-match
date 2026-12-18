import { ForbiddenException, NotFoundException, PayloadTooLargeException } from '@nestjs/common'

import { ApiException } from './api.exception'
import { toErrorResponse } from './apiException.filter'
import { INTERNAL_ERROR_MESSAGE } from './error.constant'

describe('toErrorResponse', () => {
  it('ApiException이면 code·message·issues를 그대로 담는다', () => {
    const exception = new ApiException('INVALID_INPUT', '입력값을 확인해 주세요', [
      { path: 'birthYear', message: '만 19세 이상만 가입할 수 있습니다' },
    ])

    const body = toErrorResponse(exception)

    expect(body).toEqual({
      statusCode: 400,
      code: 'INVALID_INPUT',
      message: '입력값을 확인해 주세요',
      issues: [{ path: 'birthYear', message: '만 19세 이상만 가입할 수 있습니다' }],
    })
  })

  it('issues가 없는 ApiException이면 issues 키를 넣지 않는다', () => {
    const body = toErrorResponse(new ApiException('ONBOARDING_REQUIRED', '프로필을 먼저 완성해 주세요'))

    expect(body).toEqual({ statusCode: 403, code: 'ONBOARDING_REQUIRED', message: '프로필을 먼저 완성해 주세요' })
  })

  it.each([
    [new NotFoundException('Cannot GET /nope'), 404, 'NOT_FOUND'],
    [new ForbiddenException(), 403, 'FORBIDDEN'],
  ])('Nest 기본 예외 %s이면 상태 코드에 맞는 code로 바꾸고 원래 문구를 숨긴다', (exception, statusCode, code) => {
    const body = toErrorResponse(exception)

    expect(body.statusCode).toBe(statusCode)
    expect(body.code).toBe(code)
    expect(body.message).not.toContain('Cannot GET')
  })

  it('본문이 너무 큰 요청이면 500이 아니라 INVALID_INPUT 400으로 응답한다', () => {
    const body = toErrorResponse(new PayloadTooLargeException())

    expect(body).toEqual({ statusCode: 400, code: 'INVALID_INPUT', message: expect.any(String) })
  })

  it('모르는 오류이면 내부 내용을 숨기고 INTERNAL로 응답한다', () => {
    const body = toErrorResponse(new Error('ER_DUP_ENTRY: select * from users'))

    expect(body).toEqual({ statusCode: 500, code: 'INTERNAL', message: INTERNAL_ERROR_MESSAGE })
  })
})
