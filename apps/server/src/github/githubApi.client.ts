import { Injectable } from '@nestjs/common'

import { GITHUB_GRAPHQL_URL, GITHUB_REQUEST_TIMEOUT_MS, GITHUB_UNAUTHORIZED_STATUS, OWNED_PUBLIC_REPOS_QUERY } from './github.constant'
import { GithubUnauthorizedError, GithubUnavailableError } from './github.error'
import type { IGithubLanguageData, IGithubRepoData } from './github.interface'

type TJsonObject = Record<string, unknown>

const isJsonObject = (value: unknown): value is TJsonObject => typeof value === 'object' && value !== null && !Array.isArray(value)

const toDate = (value: unknown): Date | null => {
  if (typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

const toLanguages = (languages: unknown): IGithubLanguageData[] => {
  if (!isJsonObject(languages) || !Array.isArray(languages.edges)) return []

  return languages.edges.flatMap((edge: unknown): IGithubLanguageData[] => {
    if (!isJsonObject(edge) || !isJsonObject(edge.node)) return []
    const { size } = edge
    const { name } = edge.node
    if (typeof name !== 'string' || name === '' || typeof size !== 'number' || !Number.isFinite(size) || size < 0) return []
    return [{ name, bytes: size }]
  })
}

const toRepoData = (node: unknown): IGithubRepoData | null => {
  if (!isJsonObject(node)) return null
  const { databaseId, name, description, url, stargazerCount, pushedAt, primaryLanguage, languages } = node
  if (typeof databaseId !== 'number' || !Number.isSafeInteger(databaseId) || typeof name !== 'string' || typeof url !== 'string') return null

  return {
    githubRepoId: String(databaseId),
    name,
    description: typeof description === 'string' && description.trim() !== '' ? description : null,
    url,
    primaryLanguage: isJsonObject(primaryLanguage) && typeof primaryLanguage.name === 'string' ? primaryLanguage.name : null,
    stars: typeof stargazerCount === 'number' && Number.isSafeInteger(stargazerCount) && stargazerCount >= 0 ? stargazerCount : 0,
    pushedAt: toDate(pushedAt),
    languages: toLanguages(languages),
  }
}

const toRepoNodes = (body: unknown): unknown[] => {
  if (!isJsonObject(body)) throw new GithubUnavailableError('GitHub 응답이 객체가 아님')
  if (Array.isArray(body.errors) && body.errors.length > 0) throw new GithubUnavailableError('GitHub GraphQL 응답에 errors가 있음')

  const viewer = isJsonObject(body.data) ? body.data.viewer : null
  const repositories = isJsonObject(viewer) ? viewer.repositories : null
  const nodes = isJsonObject(repositories) ? repositories.nodes : null
  if (!Array.isArray(nodes)) throw new GithubUnavailableError('GitHub 응답에 레포 목록이 없음')

  return nodes
}

@Injectable()
export class GithubApiClient {
  async fetchOwnedPublicRepos(accessToken: string): Promise<IGithubRepoData[]> {
    const nodes = toRepoNodes(await this.requestOwnedPublicRepos(accessToken))

    const reposById = new Map<string, IGithubRepoData>()
    for (const node of nodes) {
      const repo = toRepoData(node)
      if (repo && !reposById.has(repo.githubRepoId)) reposById.set(repo.githubRepoId, repo)
    }
    return [...reposById.values()]
  }

  private async requestOwnedPublicRepos(accessToken: string): Promise<unknown> {
    let response: Response
    try {
      response = await fetch(GITHUB_GRAPHQL_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'git-match',
        },
        body: JSON.stringify({ query: OWNED_PUBLIC_REPOS_QUERY }),
        signal: AbortSignal.timeout(GITHUB_REQUEST_TIMEOUT_MS),
      })
    } catch (error) {
      throw new GithubUnavailableError('GitHub에 연결하지 못함', { cause: error })
    }

    if (response.status === GITHUB_UNAUTHORIZED_STATUS) throw new GithubUnauthorizedError('GitHub가 토큰을 거부함')
    if (!response.ok) throw new GithubUnavailableError(`GitHub 응답 상태 ${response.status}`)

    try {
      const body: unknown = await response.json()
      return body
    } catch (error) {
      throw new GithubUnavailableError('GitHub 응답 본문을 읽지 못함', { cause: error })
    }
  }
}
