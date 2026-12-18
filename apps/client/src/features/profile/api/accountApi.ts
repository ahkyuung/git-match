import type { IRepoResponse, ISyncResponse } from '@/lib/api/contract.interface'
import { request } from '@/lib/api/http'

export const getRepos = (): Promise<IRepoResponse[]> => request<IRepoResponse[]>('/users/me/repos')

export const putPinnedRepos = (repoIds: number[]): Promise<IRepoResponse[]> =>
  request<IRepoResponse[]>('/users/me/pinned-repos', { method: 'PUT', body: { repoIds } })

export const putInterests = (names: string[]): Promise<string[]> => request<string[]>('/users/me/interests', { method: 'PUT', body: { names } })

export const getInterestSuggestions = (query: string): Promise<string[]> => request<string[]>(`/interests?query=${encodeURIComponent(query)}`)

export const postGithubSync = (): Promise<ISyncResponse> => request<ISyncResponse>('/github/sync', { method: 'POST' })

export const deleteAccount = (): Promise<void> => request<void>('/users/me', { method: 'DELETE' })
