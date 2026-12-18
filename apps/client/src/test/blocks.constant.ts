import type { IBlockResponse } from '@/lib/api/contract.interface'

export const BLOCKED_FIRST: IBlockResponse = { userId: 7, displayName: '차단된첫째', createdAt: '2026-10-03T00:00:00.000Z' }
export const BLOCKED_SECOND: IBlockResponse = { userId: 8, displayName: '차단된둘째', createdAt: '2026-10-04T00:00:00.000Z' }

export const ALREADY_REPORTED_BODY = { statusCode: 409, code: 'CONFLICT', message: 'already reported' }
