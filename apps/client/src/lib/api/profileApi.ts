import type { IMeResponse, IProfileInput } from './contract.interface'
import { request } from './http'

export const putProfile = (input: IProfileInput): Promise<IMeResponse> => request<IMeResponse>('/users/me/profile', { method: 'PUT', body: input })
