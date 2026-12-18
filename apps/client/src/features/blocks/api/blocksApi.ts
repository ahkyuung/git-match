import type { IBlockRequest, IBlockResponse, IReportRequest } from '@/lib/api/contract.interface'
import { request } from '@/lib/api/http'

export const getBlocks = (): Promise<IBlockResponse[]> => request<IBlockResponse[]>('/blocks')

export const postBlock = (userId: number): Promise<void> => request<void>('/blocks', { method: 'POST', body: { userId } satisfies IBlockRequest })

export const deleteBlock = (userId: number): Promise<void> => request<void>(`/blocks/${userId}`, { method: 'DELETE' })

export const postReport = (body: IReportRequest): Promise<void> => request<void>('/reports', { method: 'POST', body })
