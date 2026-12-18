export interface IGithubLanguageData {
  name: string
  bytes: number
}

export interface IGithubRepoData {
  githubRepoId: string
  name: string
  description: string | null
  url: string
  primaryLanguage: string | null
  stars: number
  pushedAt: Date | null
  languages: IGithubLanguageData[]
}

export interface ILanguageShare extends IGithubLanguageData {
  /** 0~100, 소수 둘째 자리까지 */
  percentage: number
}
