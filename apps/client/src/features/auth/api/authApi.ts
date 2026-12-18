import { request } from '@/lib/api/http'

export const postLogout = (): Promise<void> => request<void>('/auth/logout', { method: 'POST' })
