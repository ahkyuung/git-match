import { createOauthState, isSameOauthState } from './oauthState.util'

describe('createOauthState', () => {
  it('부를 때마다 다른 64자 hex 값을 만든다', () => {
    const first = createOauthState()
    const second = createOauthState()

    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(second).not.toBe(first)
  })
})

describe('isSameOauthState', () => {
  it.each([
    ['두 값이 같으면', 'abc123', 'abc123', true],
    ['한 글자가 다르면', 'abc123', 'abc124', false],
    ['길이가 다르면', 'abc123', 'abc1234', false],
    ['쿠키 값이 없으면', undefined, 'abc123', false],
    ['쿼리 값이 없으면', 'abc123', undefined, false],
    ['둘 다 없으면', undefined, undefined, false],
    ['둘 다 빈 문자열이면', '', '', false],
    ['쿼리 값이 배열로 오면', 'abc123', ['abc123'], false],
    ['쿠키 값이 객체로 오면', { state: 'abc123' }, 'abc123', false],
  ])('%s 결과는 %s·%s → %s다', (_label, expected, actual, isSame) => {
    expect(isSameOauthState(expected, actual)).toBe(isSame)
  })
})
