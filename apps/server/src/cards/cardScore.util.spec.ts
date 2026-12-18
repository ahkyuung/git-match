import { type IScoreInput, rankCandidates, scoreCandidate } from './cardScore.util'

const createScoreInput = (overrides: Partial<IScoreInput> = {}): IScoreInput => ({
  languages: [],
  interests: [],
  region: 'seoul',
  ...overrides,
})

describe('scoreCandidate', () => {
  it('겹치는 것이 없고 지역도 다르면 0점이다', () => {
    const viewer = createScoreInput({ languages: ['TypeScript'], interests: ['등산'], region: 'seoul' })
    const candidate = createScoreInput({ languages: ['Rust'], interests: ['요리'], region: 'busan' })

    expect(scoreCandidate(viewer, candidate)).toEqual({ score: 0, commonLanguages: [], commonInterests: [] })
  })

  it.each([
    [['TypeScript'], 2],
    [['TypeScript', 'Go'], 4],
    [['TypeScript', 'Go', 'Rust'], 6],
  ])('공통 언어가 %j이면 언어 점수는 %i점이다', (languages, expectedScore) => {
    const viewer = createScoreInput({ languages: ['TypeScript', 'Go', 'Rust'], region: 'seoul' })
    const candidate = createScoreInput({ languages: [...languages, 'Kotlin'], region: 'busan' })

    expect(scoreCandidate(viewer, candidate).score).toBe(expectedScore)
  })

  it.each([
    [['등산'], 3],
    [['등산', '커피'], 6],
  ])('공통 관심사가 %j이면 관심사 점수는 %i점이다', (interests, expectedScore) => {
    const viewer = createScoreInput({ interests: ['등산', '커피'], region: 'seoul' })
    const candidate = createScoreInput({ interests: [...interests, '요리'], region: 'busan' })

    expect(scoreCandidate(viewer, candidate).score).toBe(expectedScore)
  })

  it('지역이 같으면 1점을 더한다', () => {
    const viewer = createScoreInput({ region: 'jeju' })
    const candidate = createScoreInput({ region: 'jeju' })

    expect(scoreCandidate(viewer, candidate).score).toBe(1)
  })

  it('공통 언어 2개, 공통 관심사 1개, 같은 지역이면 8점이다', () => {
    const viewer = createScoreInput({ languages: ['TypeScript', 'Go'], interests: ['등산', '커피'], region: 'seoul' })
    const candidate = createScoreInput({ languages: ['Go', 'TypeScript', 'Rust'], interests: ['커피'], region: 'seoul' })

    expect(scoreCandidate(viewer, candidate).score).toBe(8)
  })

  it('공통 언어와 공통 관심사를 이름순으로 돌려준다', () => {
    const viewer = createScoreInput({ languages: ['TypeScript', 'Go', 'C'], interests: ['커피', '등산'] })
    const candidate = createScoreInput({ languages: ['Go', 'C', 'TypeScript'], interests: ['등산', '커피', '요리'] })

    const result = scoreCandidate(viewer, candidate)

    expect(result.commonLanguages).toEqual(['C', 'Go', 'TypeScript'])
    expect(result.commonInterests).toEqual(['등산', '커피'])
  })

  it('같은 이름이 한쪽에 두 번 있어도 한 번만 센다', () => {
    const viewer = createScoreInput({ languages: ['Go'], region: 'seoul' })
    const candidate = createScoreInput({ languages: ['Go', 'Go'], region: 'busan' })

    expect(scoreCandidate(viewer, candidate)).toEqual({ score: 2, commonLanguages: ['Go'], commonInterests: [] })
  })
})

describe('rankCandidates', () => {
  it('점수가 높은 순으로 놓는다', () => {
    const joinedAt = new Date('2026-01-01T00:00:00Z')
    const candidates = [
      { userId: 1, score: 2, joinedAt },
      { userId: 2, score: 9, joinedAt },
      { userId: 3, score: 5, joinedAt },
    ]

    expect(rankCandidates(candidates).map(candidate => candidate.userId)).toEqual([2, 3, 1])
  })

  it('점수가 같으면 최근에 가입한 사람이 먼저다', () => {
    const candidates = [
      { userId: 1, score: 4, joinedAt: new Date('2026-01-01T00:00:00Z') },
      { userId: 2, score: 4, joinedAt: new Date('2026-03-01T00:00:00Z') },
      { userId: 3, score: 4, joinedAt: new Date('2026-02-01T00:00:00Z') },
    ]

    expect(rankCandidates(candidates).map(candidate => candidate.userId)).toEqual([2, 3, 1])
  })

  it('점수가 가입 시각보다 먼저다', () => {
    const candidates = [
      { userId: 1, score: 1, joinedAt: new Date('2026-09-17T00:00:00Z') },
      { userId: 2, score: 2, joinedAt: new Date('2020-01-01T00:00:00Z') },
    ]

    expect(rankCandidates(candidates).map(candidate => candidate.userId)).toEqual([2, 1])
  })

  it('점수와 가입 시각이 모두 같으면 id가 큰 사람이 먼저다', () => {
    const joinedAt = new Date('2026-01-01T00:00:00Z')
    const candidates = [
      { userId: 7, score: 4, joinedAt },
      { userId: 9, score: 4, joinedAt },
      { userId: 8, score: 4, joinedAt },
    ]

    expect(rankCandidates(candidates).map(candidate => candidate.userId)).toEqual([9, 8, 7])
  })

  it('넘겨받은 배열의 순서를 바꾸지 않는다', () => {
    const joinedAt = new Date('2026-01-01T00:00:00Z')
    const candidates = [
      { userId: 1, score: 1, joinedAt },
      { userId: 2, score: 2, joinedAt },
    ]

    rankCandidates(candidates)

    expect(candidates.map(candidate => candidate.userId)).toEqual([1, 2])
  })

  it('후보가 없으면 빈 배열이다', () => {
    expect(rankCandidates([])).toEqual([])
  })
})
