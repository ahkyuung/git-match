import { LIKE_ESCAPE_CHARACTER } from './interests.constant'

// DB의 varchar 길이는 코드 포인트 단위라 이모지가 2로 세어지는 length를 쓰면 DB와 어긋남
export const countCharacters = (value: string): number => [...value].length

export const normalizeInterestNames = (names: string[]): string[] => {
  // 자모가 풀린 한글(NFD)이 같은 이름의 다른 태그가 되지 않게 합친 글자로 맞춤
  const normalized = names.map(name => name.normalize('NFC').trim().toLowerCase()).filter(name => name !== '')
  return [...new Set(normalized)]
}

export const escapeLikePattern = (value: string): string => value.replace(/[!%_]/g, character => `${LIKE_ESCAPE_CHARACTER}${character}`)
