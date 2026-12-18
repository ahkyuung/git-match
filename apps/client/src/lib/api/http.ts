import { z } from 'zod'

import type { Nullable } from '@/lib/types'

import { API_PREFIX, ERROR_CODES, FALLBACK_ERROR_MESSAGE, REFRESH_PATH, type TErrorCode } from './api.constant'
import type { IErrorIssue, IErrorResponse } from './contract.interface'

export interface IRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown
}

const errorResponseSchema = z.object({
  statusCode: z.number(),
  code: z.enum(ERROR_CODES),
  message: z.string(),
  issues: z.array(z.object({ path: z.string(), message: z.string() })).optional(),
})

export class ApiError extends Error {
  readonly statusCode: number
  readonly code: TErrorCode
  readonly issues?: IErrorIssue[]

  constructor({ statusCode, code, message, issues }: IErrorResponse) {
    super(message)
    this.name = 'ApiError'
    this.statusCode = statusCode
    this.code = code
    this.issues = issues
  }
}

let refreshPromise: Nullable<Promise<void>> = null

const send = (path: string, { body, headers, ...init }: IRequestOptions): Promise<Response> => {
  const requestHeaders = new Headers(headers)
  if (body !== undefined) requestHeaders.set('Content-Type', 'application/json')

  return fetch(`${API_PREFIX}${path}`, {
    ...init,
    headers: requestHeaders,
    credentials: 'include',
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

export const refreshSession = (): Promise<void> => {
  if (!refreshPromise) {
    // 갱신이 실패해도 원래 요청이나 소켓 연결을 다시 시도해야 하므로 실패를 삼킴
    refreshPromise = send(REFRESH_PATH, { method: 'POST' })
      .then(
        () => undefined,
        () => undefined
      )
      .finally(() => {
        refreshPromise = null
      })
  }

  return refreshPromise
}

const toApiError = async (response: Response): Promise<ApiError> => {
  const body: unknown = await response.json().catch(() => null)
  const parsed = errorResponseSchema.safeParse(body)

  if (!parsed.success) return new ApiError({ statusCode: response.status, code: 'INTERNAL', message: FALLBACK_ERROR_MESSAGE })

  return new ApiError(parsed.data)
}

export const request = async <T>(path: string, init: IRequestOptions = {}): Promise<T> => {
  let response = await send(path, init)

  if (response.status === 401 && path !== REFRESH_PATH) {
    await refreshSession()
    response = await send(path, init)
  }

  if (!response.ok) throw await toApiError(response)

  // 204와 본문 없는 201은 호출하는 쪽이 T를 void로 지정함
  const text = await response.text()
  if (text === '') return undefined as T

  // 응답 모양은 API 계약이 정하고, 호출하는 쪽이 계약 타입을 T로 지정함
  return JSON.parse(text) as T
}
