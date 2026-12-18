import type { IMatchDetailResponse, IMatchSummaryResponse } from '@/lib/api/contract.interface'
import { request } from '@/lib/api/http'

export const getMatches = (): Promise<IMatchSummaryResponse[]> => request<IMatchSummaryResponse[]>('/matches')

export const getMatch = (matchId: number): Promise<IMatchDetailResponse> => request<IMatchDetailResponse>(`/matches/${matchId}`)

export const deleteMatch = (matchId: number): Promise<void> => request<void>(`/matches/${matchId}`, { method: 'DELETE' })
