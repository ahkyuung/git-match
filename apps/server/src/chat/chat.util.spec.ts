import { ApiException } from '../common/api.exception'
import { INTERNAL_ERROR_MESSAGE } from '../common/error.constant'
import { readCookie, toSendMessageFailure, toUserRoom, truncateToSeconds } from './chat.util'

describe('toUserRoom', () => {
  it('사용자 id를 넣으면 user:{id} 방 이름을 준다', () => {
    expect(toUserRoom(7)).toBe('user:7')
  })
})

describe('readCookie', () => {
  it.each([
    ['gm_access=abc', 'abc'],
    ['other=1; gm_access=abc; last=2', 'abc'],
    ['other=1;gm_access=abc', 'abc'],
    ['gm_access=a.b-c_d=', 'a.b-c_d='],
    ['gm_access="quoted"', 'quoted'],
    ['gm_access=a%20b', 'a b'],
    ['gm_access=first; gm_access=second', 'first'],
  ])('쿠키 헤더가 %s이면 gm_access 값은 %s다', (header, expected) => {
    expect(readCookie(header, 'gm_access')).toBe(expected)
  })

  it.each([[undefined], [''], ['other=1'], ['gm_access_extra=1'], ['xgm_access=1'], ['gm_access'], [';;;']])(
    '쿠키 헤더가 %s이면 gm_access를 찾지 못한다',
    header => {
      expect(readCookie(header, 'gm_access')).toBeUndefined()
    }
  )

  it('값이 잘못된 퍼센트 인코딩이면 오류 없이 원래 값을 준다', () => {
    expect(readCookie('gm_access=%E0%A4%A', 'gm_access')).toBe('%E0%A4%A')
  })
})

describe('truncateToSeconds', () => {
  it.each([
    ['2026-10-04T09:00:00.789Z', '2026-10-04T09:00:00.000Z'],
    ['2026-10-04T09:00:00.999Z', '2026-10-04T09:00:00.000Z'],
    ['2026-10-04T09:00:01.000Z', '2026-10-04T09:00:01.000Z'],
  ])('%s를 넣으면 밀리초를 버린 %s를 준다', (input, expected) => {
    expect(truncateToSeconds(new Date(input)).toISOString()).toBe(expected)
  })
})

describe('toSendMessageFailure', () => {
  it('ApiException이면 그 code와 message를 ok: false와 함께 준다', () => {
    const exception = new ApiException('NOT_FOUND', '매칭을 찾을 수 없습니다', [{ path: 'matchId', message: '없음' }])

    expect(toSendMessageFailure(exception)).toEqual({ ok: false, code: 'NOT_FOUND', message: '매칭을 찾을 수 없습니다' })
  })

  it('모르는 오류이면 내용을 숨기고 INTERNAL과 일반 문구를 준다', () => {
    expect(toSendMessageFailure(new Error('ER_LOCK_DEADLOCK: secret'))).toEqual({ ok: false, code: 'INTERNAL', message: INTERNAL_ERROR_MESSAGE })
  })
})
