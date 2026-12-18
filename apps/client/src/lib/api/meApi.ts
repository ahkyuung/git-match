import type { IMeResponse } from './contract.interface'
import { request } from './http'

export const getMe = (): Promise<IMeResponse> => request<IMeResponse>('/users/me')
