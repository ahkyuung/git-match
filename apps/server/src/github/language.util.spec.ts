import { LANGUAGE_MAX_COUNT } from '../common/domain.constant'
import type { IGithubLanguageData, IGithubRepoData } from './github.interface'
import { aggregateLanguages } from './language.util'

const createRepo = (languages: IGithubLanguageData[]): IGithubRepoData => ({
  githubRepoId: '1',
  name: 'repo',
  description: null,
  url: 'https://github.com/octocat/repo',
  primaryLanguage: null,
  stars: 0,
  pushedAt: null,
  languages,
})

describe('aggregateLanguages', () => {
  it('여러 레포에 같은 언어가 있으면 바이트를 합쳐 많은 순으로 돌려준다', () => {
    const repos = [
      createRepo([
        { name: 'TypeScript', bytes: 300 },
        { name: 'CSS', bytes: 100 },
      ]),
      createRepo([
        { name: 'Go', bytes: 500 },
        { name: 'TypeScript', bytes: 100 },
      ]),
    ]

    const languages = aggregateLanguages(repos)

    expect(languages).toEqual([
      { name: 'Go', bytes: 500, percentage: 50 },
      { name: 'TypeScript', bytes: 400, percentage: 40 },
      { name: 'CSS', bytes: 100, percentage: 10 },
    ])
  })

  it('비율은 소수 둘째 자리까지 반올림한다', () => {
    const repos = [
      createRepo([
        { name: 'TypeScript', bytes: 2 },
        { name: 'Go', bytes: 1 },
      ]),
    ]

    const languages = aggregateLanguages(repos)

    expect(languages.map(language => language.percentage)).toEqual([66.67, 33.33])
  })

  it('언어가 상한보다 많으면 상위만 남기고 비율은 잘린 언어까지 포함한 전체 합으로 계산한다', () => {
    const extraCount = 2
    const names = Array.from({ length: LANGUAGE_MAX_COUNT + extraCount }, (_, index) => `lang${index}`)
    const repos = [createRepo(names.map((name, index) => ({ name, bytes: 100 - index })))]
    const totalBytes = names.reduce((sum, _, index) => sum + (100 - index), 0)

    const languages = aggregateLanguages(repos)

    expect(languages.map(language => language.name)).toEqual(names.slice(0, LANGUAGE_MAX_COUNT))
    expect(languages[0]?.percentage).toBe(Math.round((100 / totalBytes) * 10000) / 100)
    expect(languages.reduce((sum, language) => sum + language.percentage, 0)).toBeLessThan(100)
  })

  it('바이트가 같으면 이름순으로 정해 결과가 흔들리지 않는다', () => {
    const repos = [
      createRepo([
        { name: 'Rust', bytes: 10 },
        { name: 'Go', bytes: 10 },
      ]),
    ]

    const languages = aggregateLanguages(repos)

    expect(languages.map(language => language.name)).toEqual(['Go', 'Rust'])
  })

  it.each([
    ['레포가 없으면', []],
    ['레포에 언어가 하나도 없으면', [createRepo([]), createRepo([])]],
    ['모든 언어의 바이트가 0이면', [createRepo([{ name: 'TypeScript', bytes: 0 }]), createRepo([{ name: 'Go', bytes: 0 }])]],
  ])('%s 0으로 나누지 않고 빈 배열을 돌려준다', (_, repos) => {
    expect(aggregateLanguages(repos)).toEqual([])
  })

  it('바이트가 0인 언어는 다른 언어가 있어도 결과에서 뺀다', () => {
    const repos = [
      createRepo([
        { name: 'TypeScript', bytes: 10 },
        { name: 'Makefile', bytes: 0 },
      ]),
    ]

    const languages = aggregateLanguages(repos)

    expect(languages).toEqual([{ name: 'TypeScript', bytes: 10, percentage: 100 }])
  })
})
