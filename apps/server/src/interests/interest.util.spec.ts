import { countCharacters, escapeLikePattern, normalizeInterestNames } from './interest.util'

describe('normalizeInterestNames', () => {
  it.each([
    ['앞뒤 공백', ['  rust  ', '\tgo\n'], ['rust', 'go']],
    ['대문자', ['TypeScript', 'GO'], ['typescript', 'go']],
    ['공백만 있는 값', ['rust', '   ', ''], ['rust']],
    ['대소문자만 다른 중복', ['React', 'react', 'REACT '], ['react']],
    ['이모지', ['🎸 기타', '☕️'], ['🎸 기타', '☕️']],
    ['빈 배열', [], []],
  ])('%s이면 정규화한 이름만 남긴다', (_label, names, expected) => {
    expect(normalizeInterestNames(names)).toEqual(expected)
  })

  it('중복을 지워도 처음 나온 순서를 지킨다', () => {
    expect(normalizeInterestNames(['등산', 'Rust', '등산', 'go', 'rust'])).toEqual(['등산', 'rust', 'go'])
  })

  it('자모가 풀린 한글이면 합친 글자로 바꿔 같은 이름으로 본다', () => {
    const decomposed = '등산'.normalize('NFD')

    expect(normalizeInterestNames([decomposed, '등산'])).toEqual(['등산'])
  })
})

describe('countCharacters', () => {
  it.each([
    ['rust', 4],
    ['등산', 2],
    ['🎸', 1],
    // 변형 선택자(U+FE0F)도 DB는 한 글자로 셈
    ['☕️', 2],
    ['', 0],
  ])('%s의 글자 수는 %d이다', (value, expected) => {
    expect(countCharacters(value)).toBe(expected)
  })
})

describe('escapeLikePattern', () => {
  it.each([
    ['rust', 'rust'],
    ['100%', '100!%'],
    ['snake_case', 'snake!_case'],
    ['wow!', 'wow!!'],
    ['%_!', '!%!_!!'],
  ])('%s이면 LIKE 특수문자를 %s로 이스케이프한다', (value, expected) => {
    expect(escapeLikePattern(value)).toBe(expected)
  })
})
